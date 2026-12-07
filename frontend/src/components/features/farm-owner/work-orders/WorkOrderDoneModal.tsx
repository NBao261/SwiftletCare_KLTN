import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, FilterChip, Input, Modal, Textarea } from '@/components/ui';
import FieldError from '@/components/ui/FieldError';
import { missingMaintenancePhoto } from '@/components/features/farm-owner/work-orders/maintenancePhoto';
import {
  EMPTY_OUTCOME_FORM, falseAlertGroupOf, hasOutcomeErrors, outcomesFor, toCompleteInput, validateOutcomeForm,
  type FalseAlertGroup, type OutcomeErrorCode, type OutcomeForm,
} from '@/components/features/farm-owner/work-orders/workOrderOutcome';
import { NO_VALUE } from '@/constants/display';
import { PARAMETER_LABELS } from '@/constants/parameterLabels';
import { CAUSE_ALERT_TYPES, SITE_CAUSES } from '@/constants/siteCause';
import {
  DEFAULT_DETECTION_TUNING, DEFAULT_RETURN_RATE_DROP_PCT, parameterKeysOf, parameterLimitOf,
} from '@/constants/tuningLimits';
import { workOrderDict, type WorkOrderKey } from '@/constants/workOrders.i18n';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { usePermission } from '@/hooks/common/usePermission';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useWorkOrder, useWorkOrderActions } from '@/hooks/farm-owner/useWorkOrders';
import { useHouses, useZone } from '@/hooks/shared/useFarms';
import { localizeWorkOrderTitle } from '@/lib/helpers';
import { formatExactNumber } from '@/lib/i18n';
import { useLanguageStore } from '@/stores/languageStore';
import { useToastStore } from '@/stores/toastStore';
import type { VisitOutcome, WorkOrder, WorkOrderStatus } from '@/types';

// Giới hạn ảnh và ghi chú theo api-spec
const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const NOTE_MAX_LENGTH = 2000;
const PART_MAX_LENGTH = 200;

// Câu lỗi của từng mã lỗi trường
const ERROR_KEY: Record<OutcomeErrorCode, WorkOrderKey> = {
  required: 'done.errorRequired',
  number: 'done.errorNumber',
  range: 'done.errorRange',
  proposal: 'done.errorProposal',
  replaced: 'done.errorReplaced',
  photo: 'done.photoNeeded',
};

// Câu báo thành công theo trạng thái phiếu sau khi gửi
function successKey(status: WorkOrderStatus, isTechnician: boolean, isInstallation: boolean): WorkOrderKey {
  if (status === 'WAITING_PARTS') return 'done.doneWaitingParts';
  // Phiếu lắp đặt kiểm thiết bị gửi đủ dữ liệu, không kiểm phục hồi
  if (status === 'VERIFYING' && isInstallation) return isTechnician ? 'done.doneCommissioningTechnician' : 'done.doneCommissioning';
  if (status === 'IN_PROGRESS') return 'done.doneNotResolved';
  if (status === 'VERIFYING') return isTechnician ? 'done.doneVerifyingTechnician' : 'done.doneVerifying';
  return isTechnician ? 'done.doneAwaitingTechnician' : 'done.doneAwaiting';
}

// Giá trị đang chạy của nhóm tham số: ngưỡng và tham số phát hiện của Zone, mức giảm tỷ lệ về tổ của nhà
function useCurrentValues(workOrder: WorkOrder | null, group: FalseAlertGroup | null): Record<string, number> {
  const zoneGroup = group === 'thresholds' || group === 'detection';
  const { data: zone } = useZone(zoneGroup ? workOrder?.zone_id ?? undefined : undefined);
  const { data: houses } = useHouses(group === 'return_rate_drop' ? workOrder?.farm_id : undefined);
  return useMemo(() => {
    const values: Record<string, number> = {};
    if (group === 'thresholds' && zone) Object.assign(values, zone.thresholds);
    if (group === 'detection') Object.assign(values, DEFAULT_DETECTION_TUNING, zone?.detection_tuning);
    if (group === 'return_rate_drop') {
      const house = houses?.find(item => item._id === workOrder?.house_id);
      values.return_rate_drop_pct = house?.bird_count_tuning?.return_rate_drop_pct ?? DEFAULT_RETURN_RATE_DROP_PCT;
    }
    return values;
  }, [group, zone, houses, workOrder?.house_id]);
}

// Báo xong: phiếu sửa chữa chọn kết cục của lần tới nhà, phiếu bảo trì báo theo checklist
export default function WorkOrderDoneModal({ workOrder, onClose }: { workOrder: WorkOrder | null; onClose: () => void }): JSX.Element {
  const { t } = useTranslation(workOrderDict);
  const lang = useLanguageStore(state => state.lang);
  const apiErrorMessage = useApiErrorMessage();
  const push = useToastStore(state => state.push);
  const { complete } = useWorkOrderActions();
  // Kỹ thuật viên báo xong thì chủ nhà yến duyệt, không phải người bấm
  const isTechnician = usePermission('FARM_TECHNICIAN');
  // Danh sách không kèm ảnh: đọc chi tiết để biết phiếu (mở lại) đã có bao nhiêu ảnh
  const { data: detail } = useWorkOrder(workOrder?._id ?? null);
  const [outcome, setOutcome] = useState<VisitOutcome>('FIXED');
  const [form, setForm] = useState<OutcomeForm>(EMPTY_OUTCOME_FORM);
  // Lỗi trường chỉ hiện sau lần bấm gửi đầu tiên
  const [isSubmitted, setIsSubmitted] = useState(false);

  const outcomes = workOrder ? outcomesFor(workOrder) : [];
  const isRepair = outcomes.length > 0;
  const group = falseAlertGroupOf(workOrder?.alert_type ?? null);
  const currentValues = useCurrentValues(workOrder, outcome === 'FALSE_ALERT' ? group : null);
  const needsCause = Boolean(workOrder?.alert_type && CAUSE_ALERT_TYPES.has(workOrder.alert_type));
  const errors = validateOutcomeForm(isRepair ? outcome : 'FIXED', form, { needsCause, group, currentValues });
  const shownErrors = isSubmitted ? errors : { proposedKeys: {} };
  const photoSlots = Math.max(MAX_PHOTOS - (detail?.photo_urls?.length ?? 0), 0);
  // Bảo trì chưa có ảnh nào thì chưa báo xong được
  const needsMaintenancePhoto = missingMaintenancePhoto(detail ?? workOrder, form.photos.length);
  // Bảo trì và lắp đặt báo xong khi mọi mục checklist đã có kết quả (backend trả 422 nếu thiếu)
  const pendingChecklist = isRepair ? 0 : ((detail ?? workOrder)?.checklist ?? []).filter(item => !item.result).length;
  const badPhoto = form.photos.some(photo => photo.size > MAX_PHOTO_BYTES || !PHOTO_TYPES.includes(photo.type));
  // Nguyên nhân hỏi khi đã sửa: xử lý xong, hoặc thiết bị hỏng đã thay tại chỗ; lắp đặt không có nguyên nhân hỏng
  const isInstallation = workOrder?.kind === 'INSTALLATION';
  const shouldShowCause = !isInstallation && (!isRepair || outcome === 'FIXED' || (outcome === 'DEVICE_DAMAGED' && form.replacedOnSite === true));
  const shouldShowPhotos = !isRepair || outcome !== 'NOT_RESOLVED';

  // Popup không unmount giữa các lần mở: xoá lựa chọn cũ mỗi lần mở
  useEffect(() => {
    if (!workOrder) return;
    setOutcome('FIXED');
    setForm(EMPTY_OUTCOME_FORM);
    setIsSubmitted(false);
  }, [workOrder]);

  function update(patch: Partial<OutcomeForm>): void {
    setForm(current => ({ ...current, ...patch }));
  }

  // Đổi kết cục thì bỏ ảnh đã chọn: ô ảnh dựng lại trống, không gửi hay kiểm ảnh người dùng không còn thấy
  function chooseOutcome(next: VisitOutcome): void {
    setOutcome(next);
    update({ photos: [] });
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (!workOrder) return;
    setIsSubmitted(true);
    if (hasOutcomeErrors(errors) || badPhoto || needsMaintenancePhoto || pendingChecklist > 0) return;
    const input = isRepair
      ? toCompleteInput(outcome, form)
      : { cause: form.cause ?? undefined, work_note: form.note.trim() || undefined, photos: form.photos };
    complete.mutate(
      { workOrder, input },
      {
        onSuccess: response => {
          push(t(successKey(response.data.data.status, isTechnician, isInstallation)));
          onClose();
        },
        onError: error => push(apiErrorMessage(error), 'error'),
      },
    );
  }

  return (
    <Modal open={Boolean(workOrder)} onClose={onClose} title={t('done.title')} size="lg" closeOnBackdrop={!complete.isPending}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <hr className="border-gray-200" />
        {workOrder && <p className="text-h2 text-charcoal">{localizeWorkOrderTitle(workOrder, lang)}</p>}

        {/* Kết cục của lần tới nhà (chỉ phiếu sửa chữa) */}
        {isRepair && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-h3 text-charcoal">{t('done.outcome')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {outcomes.map(item => (
                <FilterChip key={item} size="lg" active={outcome === item} label={t(`outcome.${item}`)} onClick={() => chooseOutcome(item)} />
              ))}
            </div>
          </fieldset>
        )}

        {/* Báo động giả: số đo tại chỗ và giá trị đề xuất */}
        {isRepair && outcome === 'FALSE_ALERT' && group && (
          <FalseAlertFields
            group={group}
            form={form}
            currentValues={currentValues}
            errors={shownErrors}
            onChange={update}
          />
        )}

        {/* Thiết bị hỏng: bộ phận, đã thay tại chỗ hay chưa */}
        {isRepair && outcome === 'DEVICE_DAMAGED' && (
          <div className="flex flex-col gap-4">
            <Input
              id="work-order-part"
              label={t('done.part')}
              placeholder={t('done.partPlaceholder')}
              maxLength={PART_MAX_LENGTH}
              value={form.part}
              error={shownErrors.part ? t(ERROR_KEY[shownErrors.part]) : undefined}
              onChange={event => update({ part: event.target.value })}
            />
            <fieldset className="flex flex-col gap-2">
              <legend className="label-caption mb-1">{t('done.replacedOnSite')}</legend>
              <div className="flex flex-wrap gap-2">
                <FilterChip active={form.replacedOnSite === true} label={t('done.replacedYes')} onClick={() => update({ replacedOnSite: true })} />
                {/* Phiếu không gắn thiết bị thì không xin được thiết bị từ kho (backend 422) */}
                {workOrder?.node_id && (
                  <FilterChip active={form.replacedOnSite === false} label={t('done.replacedNo')} onClick={() => update({ replacedOnSite: false })} />
                )}
              </div>
              {shownErrors.replacedOnSite && <FieldError>{t(ERROR_KEY[shownErrors.replacedOnSite])}</FieldError>}
            </fieldset>
          </div>
        )}

        {/* Chưa xử lý được: những gì đã thử */}
        {isRepair && outcome === 'NOT_RESOLVED' && (
          <Textarea
            id="work-order-tried"
            label={t('done.tried')}
            rows={3}
            maxLength={NOTE_MAX_LENGTH}
            placeholder={t('done.triedPlaceholder')}
            value={form.triedNote}
            error={shownErrors.triedNote ? t(ERROR_KEY[shownErrors.triedNote]) : undefined}
            onChange={event => update({ triedNote: event.target.value })}
          />
        )}

        {/* Nguyên nhân tìm thấy tại chỗ */}
        {shouldShowCause && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-h3 text-charcoal">{t('done.cause')}</legend>
            <p className="text-sm text-warmGray">{t(needsCause ? 'done.causeRequired' : 'done.causeHint')}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SITE_CAUSES.map(item => (
                <FilterChip
                  key={item}
                  size="lg"
                  active={form.cause === item}
                  label={t(`cause.${item}`)}
                  onClick={() => update({ cause: form.cause === item ? null : item })}
                />
              ))}
            </div>
            {shownErrors.cause && <FieldError>{t(ERROR_KEY[shownErrors.cause])}</FieldError>}
          </fieldset>
        )}

        {/* Việc đã làm và ảnh tại nhà */}
        {shouldShowPhotos && (
          <>
            <Textarea
              id="work-order-note"
              label={t('done.note')}
              rows={3}
              maxLength={NOTE_MAX_LENGTH}
              placeholder={t('done.notePlaceholder')}
              value={form.note}
              onChange={event => update({ note: event.target.value })}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="work-order-photos" className="label-caption">{t('done.photos', { n: photoSlots })}</label>
              <input
                id="work-order-photos"
                key={outcome}
                type="file"
                accept={PHOTO_TYPES.join(',')}
                multiple
                disabled={photoSlots <= 0}
                className="text-sm"
                onChange={event => update({ photos: Array.from(event.target.files ?? []).slice(0, photoSlots) })}
              />
              {workOrder && workOrder.kind !== 'REPAIR' && (
                <p className={needsMaintenancePhoto ? 'text-xs font-semibold text-alertRed' : 'text-xs text-warmGray'}>
                  {t(workOrder.kind === 'INSTALLATION' ? 'done.photoRequiredInstallation' : 'done.photoRequired')}
                </p>
              )}
              {(outcome === 'FALSE_ALERT' || outcome === 'DEVICE_DAMAGED') && isRepair && !shownErrors.photos && (
                <p className="text-xs text-warmGray">{t('done.photoNeeded')}</p>
              )}
              {shownErrors.photos && <FieldError>{t(ERROR_KEY[shownErrors.photos])}</FieldError>}
              {badPhoto && <FieldError>{t('done.photoInvalid')}</FieldError>}
            </div>
          </>
        )}

        {pendingChecklist > 0 && <FieldError>{t('done.checklistPending', { n: pendingChecklist })}</FieldError>}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={complete.isPending}>{t('form.cancel')}</Button>
          <Button type="submit" disabled={badPhoto || needsMaintenancePhoto || pendingChecklist > 0} loading={complete.isPending}>{t('action.done')}</Button>
        </div>
      </form>
    </Modal>
  );
}

interface FalseAlertFieldsProps {
  group: FalseAlertGroup;
  form: OutcomeForm;
  currentValues: Record<string, number>;
  errors: { measuredValue?: OutcomeErrorCode; proposal?: OutcomeErrorCode; proposedKeys: Record<string, OutcomeErrorCode> };
  onChange: (patch: Partial<OutcomeForm>) => void;
}

// Số đo tại chỗ và một ô đề xuất cho mỗi tham số của nhóm, kèm giá trị đang chạy
function FalseAlertFields({ group, form, currentValues, errors, onChange }: FalseAlertFieldsProps): JSX.Element {
  const { t } = useTranslation(workOrderDict);
  const lang = useLanguageStore(state => state.lang);
  // Số giữ chữ số lẻ có thật, không thêm số 0 thừa
  const exact = (value: number): string => formatExactNumber(value, lang, 2);
  return (
    <div className="flex flex-col gap-4">
      <Input
        id="work-order-measured"
        label={t('done.measured')}
        inputMode="decimal"
        value={form.measuredValue}
        error={errors.measuredValue ? t(ERROR_KEY[errors.measuredValue]) : undefined}
        onChange={event => onChange({ measuredValue: event.target.value })}
      />
      <p className="-mt-2 text-xs text-warmGray">{t('done.measuredHint')}</p>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-h3 text-charcoal">{t('done.proposed')} · {t(`done.group.${group}`)}</legend>
        <p className="text-sm text-warmGray">{t('done.proposedHint')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {parameterKeysOf(group).map(key => {
            const limit = parameterLimitOf(group, key);
            const current = currentValues[key];
            const error = errors.proposedKeys[key];
            return (
              <div key={key} className="flex flex-col gap-1">
                <Input
                  id={`work-order-proposed-${key}`}
                  label={PARAMETER_LABELS[key] ?? key}
                  inputMode="decimal"
                  value={form.proposed[key] ?? ''}
                  error={error ? t(ERROR_KEY[error]) : undefined}
                  onChange={event => onChange({ proposed: { ...form.proposed, [key]: event.target.value } })}
                />
                <span className="text-xs text-warmGray">
                  {t('done.current', { value: current === undefined ? NO_VALUE : exact(current) })}
                  {limit && ` · ${t('done.range', { min: exact(limit.min), max: exact(limit.max) })}`}
                </span>
              </div>
            );
          })}
        </div>
        {errors.proposal && <FieldError>{t(ERROR_KEY[errors.proposal])}</FieldError>}
      </fieldset>
    </div>
  );
}
