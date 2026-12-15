import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  WORK_ORDER_STATUS_TONE, hasChecklist, needsDeviceRegistration, workOrderActions, type OwnerAction, type WorkOrderActor,
} from '@/components/features/farm-owner/work-orders/workOrder.utils';
import { pendingChanges, toggleDraft, type ChecklistDraft } from '@/components/features/farm-owner/work-orders/checklistDraft';
import { DEVICE_SETUP_PATH, installationSetupState } from '@/components/features/farm-owner/onboarding/deviceSetupState';
import { useInstallationPlan } from '@/hooks/shared/useInstallationPlans';
import { Badge, Button, ConfirmModal, LoadingSkeleton, type BadgeTone } from '@/components/ui';
import { Drawer } from '@/components/ui/Drawer';
import { NO_VALUE } from '@/constants/display';
import { PARAMETER_LABELS } from '@/constants/parameterLabels';
import { workOrderDict, type WorkOrderKey } from '@/constants/workOrders.i18n';
import { expertDecisionRights } from '@/hooks/domain-expert/expertDecisionRights';
import { useFarms } from '@/hooks/shared/useFarms';
import { formatExactNumber } from '@/lib/i18n';
import { useAuthStore } from '@/stores/authStore';
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage';
import { useTranslation } from '@/hooks/common/useTranslation';
import { localizeWorkOrderTitle } from '@/lib/helpers';
import { useLanguageStore } from '@/stores/languageStore';
import { useWorkOrder, useWorkOrderActions } from '@/hooks/farm-owner/useWorkOrders';
import { useToastStore } from '@/stores/toastStore';
import type { ChecklistResult, WorkOrder, WorkOrderReplacement } from '@/types';
import LoadError from '@/components/ui/LoadError'

// Một dòng nhãn: giá trị
function Field({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-warmGray">{label}</dt>
      <dd className="text-sm font-semibold text-charcoal">{children}</dd>
    </div>
  );
}

// Nút thao tác: việc chính nổi bật, huỷ màu nguy hiểm
const ACTION_VARIANT: Record<OwnerAction, 'primary' | 'secondary' | 'danger'> = {
  start: 'primary', done: 'primary', receive: 'primary', approve: 'primary', reopen: 'secondary', reassign: 'secondary', cancel: 'danger',
};

// Ba mốc của thiết bị thay theo thứ tự
function replacementSteps(replacement: WorkOrderReplacement): { key: WorkOrderKey; at: string | null }[] {
  return [
    { key: 'detail.replacementRequested', at: replacement.requested_at },
    { key: 'detail.replacementAllocated', at: replacement.allocated_at },
    { key: 'detail.replacementReceived', at: replacement.received_at },
  ];
}

// Mục checklist: đạt xanh, hỏng đỏ
const CHECKLIST_TONE: Record<ChecklistResult, BadgeTone> = { OK: 'positive', DEFECT: 'critical' };

interface WorkOrderDetailDrawerProps {
  // Work Order đang mở; null = đóng
  workOrderId: string | null;
  houseNames: Map<string, string>;
  // Tên thành viên farm theo id, cho người đổi trạng thái trong diễn biến
  personNames: Map<string, string>;
  // Chủ nhà yến mọi thao tác, kỹ thuật viên bắt đầu và báo xong, chuyên gia chỉ xem
  actor: WorkOrderActor;
  onAction: (action: OwnerAction, workOrder: WorkOrder) => void;
  onClose: () => void;
}

// Chi tiết Work Order
export default function WorkOrderDetailDrawer({
  workOrderId, houseNames, personNames, actor, onAction, onClose,
}: WorkOrderDetailDrawerProps): JSX.Element {
  const { t, dateTime } = useTranslation(workOrderDict);
  const lang = useLanguageStore(state => state.lang);
  const apiErrorMessage = useApiErrorMessage();
  const { data: workOrder, isLoading, isError, error, refetch } = useWorkOrder(workOrderId);
  const actions = workOrder ? workOrderActions(workOrder, actor) : [];
  // Số giữ chữ số lẻ có thật, không thêm số 0 thừa
  const exact = (value: number): string => formatExactNumber(value, lang, 2);
  // Người quyết đề xuất: chỉ chuyên gia
  const role = useAuthStore(state => state.user?.role);
  const { data: farms } = useFarms();
  const farm = farms?.find(item => item._id === workOrder?.farm_id);
  const canDecideProposal = expertDecisionRights(role, farm).canEditParameters;
  function replacementLine(replacement: WorkOrderReplacement): string {
    if (!replacement.allocated_at) return t('detail.replacementWaiting');
    if (replacement.device_id) return t('detail.replacementDevice', { device: replacement.device_id });
    return t('detail.replacementAllocatedNoLabel');
  }
  const push = useToastStore(state => state.push);
  const navigate = useNavigate();
  const { recordChecklist } = useWorkOrderActions();
  // Tick trước, lưu một lần: kết quả chọn chưa lưu nằm trong nháp, chỉ nút Lưu mới gọi backend
  const [draft, setDraft] = useState<ChecklistDraft>({});
  const [isSaving, setIsSaving] = useState(false);
  // Ghi Lỗi khi thiết bị lắp đặt chưa đăng ký là báo thiết bị hỏng: hỏi xác nhận trước khi lưu
  const [isDefectConfirmOpen, setIsDefectConfirmOpen] = useState(false);
  // Đóng ngăn khi còn mục tick chưa lưu: hỏi trước khi bỏ
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  // Mở phiếu khác thì bỏ nháp của phiếu trước
  useEffect(() => { setDraft({}); setIsDefectConfirmOpen(false); setIsDiscardOpen(false); }, [workOrderId]);
  // Người làm phiếu phòng ngừa (chủ nhà yến hoặc kỹ thuật viên) ghi kết quả từng mục (ghi chú và ảnh từng mục ở mobile)
  const canRecordChecklist = actor !== 'reader' && workOrder?.status === 'IN_PROGRESS';
  const changes = workOrder ? pendingChanges(workOrder.checklist ?? [], draft) : [];
  // Mục Đạt gửi cùng lúc; mục Hỏng gửi sau, lần lượt. Mục đã lưu rời khỏi nháp, mục lỗi giữ để thử lại
  async function saveChecklist(): Promise<void> {
    if (!workOrder) return;
    setIsDefectConfirmOpen(false);
    setIsSaving(true);
    const save = async (change: (typeof changes)[number]) => {
      await recordChecklist.mutateAsync({ workOrder, ...change });
      setDraft(previous => { const { [change.itemIndex]: _saved, ...rest } = previous; return rest; });
    };
    try {
      const passed = await Promise.allSettled(changes.filter(change => change.result === 'OK').map(save));
      const failed = passed.find(result => result.status === 'rejected');
      if (failed) throw (failed as PromiseRejectedResult).reason;
      for (const change of changes.filter(item => item.result === 'DEFECT')) await save(change);
      push(t('checklist.savedAll'));
    } catch (saveError) {
      push(apiErrorMessage(saveError), 'error');
    } finally {
      setIsSaving(false);
    }
  }
  function requestClose(): void {
    if (changes.length > 0) setIsDiscardOpen(true);
    else onClose();
  }
  function requestSave(): void {
    if (workOrder && needsDeviceRegistration(workOrder) && changes.some(change => change.result === 'DEFECT')) setIsDefectConfirmOpen(true);
    else void saveChecklist();
  }
  // Dòng kế hoạch của phiếu lắp đặt: cho biết đây là Bộ điều khiển hay camera và mã máy cần thiết lập
  const installationPlan = useInstallationPlan(workOrder?.kind === 'INSTALLATION' ? workOrder.installation_plan_id : null);
  const installationLine = installationPlan.data?.devices.find(line => line._id === workOrder?.installation_line_id);
  // Mở thiết lập đúng thiết bị của phiếu: loại, mã máy, nhà (và Zone của Bộ điều khiển) điền sẵn
  function openDeviceSetup(order: WorkOrder): void {
    navigate(DEVICE_SETUP_PATH, { state: installationSetupState(order, installationLine) });
  }

  return (
    <Drawer open={Boolean(workOrderId)} onClose={requestClose} title={t('detail.title')}>
      {/* Drawer không tự cuộn: vùng cuộn đặt ở đây như HealthDayDrawer */}
      <div className="-mx-6 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-2 [&>*]:shrink-0">
        {isLoading ? (
          <LoadingSkeleton count={4} className="h-16 w-full" />
        ) : isError || !workOrder ? (
          <LoadError title={t('detail.loadFailed')} error={error} onRetry={() => void refetch()} />
        ) : (
          <>
            {/* Việc cần làm + trạng thái */}
            <section className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-base font-semibold text-charcoal">{localizeWorkOrderTitle(workOrder, lang)}</p>
                <Badge tone={WORK_ORDER_STATUS_TONE[workOrder.status]}>{t(`status.${workOrder.status}`)}</Badge>
              </div>
              {workOrder.description && <p className="whitespace-pre-line text-sm text-graphite">{workOrder.description}</p>}
              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-warmGray/30 p-3">
                <Field label={t('detail.house')}>{houseNames.get(workOrder.house_id) ?? NO_VALUE}</Field>
                <Field label={t('detail.origin')}>{t(`origin.${workOrder.origin}`)}</Field>
                {workOrder.alert_type && <Field label={t('detail.alertType')}>{t(`alertType.${workOrder.alert_type}`)}</Field>}
                <Field label={t('detail.assignee')}>{workOrder.assignee?.full_name ?? t('cell.unassigned')}</Field>
                <Field label={t('detail.openedBy')}>{workOrder.opened_by?.full_name ?? t('detail.system')}</Field>
                <Field label={t('detail.openedAt')}>{dateTime(workOrder.opened_at)}</Field>
                {workOrder.escalated_at && <Field label={t('detail.escalatedAt')}>{dateTime(workOrder.escalated_at)}</Field>}
              </dl>
              {/* Thiết bị đã rời chỗ: chủ nhà yến kiểm tại nhà yến rồi duyệt hoặc huỷ */}
              {workOrder.device_left && (
                <div className="flex flex-col gap-1.5 rounded-xl border border-warmGray/30 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="warning">{t(`deviceLeft.${workOrder.device_left.kind}`)}</Badge>
                    <span className="text-xs text-warmGray">{dateTime(workOrder.device_left.at)}</span>
                  </div>
                  <p className="text-sm text-graphite">{t('deviceLeft.hint')}</p>
                </div>
              )}
            </section>

            {/* Kết cục của lần tới nhà (phiếu sửa chữa) */}
            {workOrder.outcome && (
              <section className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-charcoal">{t('detail.outcome')}</p>
                <div className="flex flex-col gap-3 rounded-xl border border-warmGray/30 p-3">
                  <Badge tone="neutral" className="self-start">{t(`outcome.${workOrder.outcome}`)}</Badge>
                  {workOrder.outcome === 'FALSE_ALERT' && workOrder.false_alert && (
                    <>
                      <dl><Field label={t('detail.measured')}>{exact(workOrder.false_alert.measured_value)}</Field></dl>
                      <div className="flex flex-col gap-1">
                        <span className="text-xs text-warmGray">{t('detail.proposed')}</span>
                        <ul className="flex flex-col gap-0.5 text-sm text-charcoal">
                          {Object.entries(workOrder.false_alert.proposed).map(([key, value]) => (
                            <li key={key}>{t('detail.proposedRow', { name: PARAMETER_LABELS[key] ?? key, value: exact(value) })}</li>
                          ))}
                        </ul>
                      </div>
                      {workOrder.false_alert.review_id && canDecideProposal && (
                        <Link to="/domain-expert/reviews?tab=proposals" className="self-start text-sm font-semibold text-charcoal underline">
                          {t('detail.viewProposal')}
                        </Link>
                      )}
                    </>
                  )}
                  {workOrder.outcome === 'DEVICE_DAMAGED' && workOrder.damage && (
                    <dl className="grid grid-cols-2 gap-3">
                      <Field label={t('detail.part')}>{workOrder.damage.part}</Field>
                      <Field label={t('detail.replacedOnSite')}>
                        {t(workOrder.damage.replaced_on_site ? 'detail.replacedYes' : 'detail.replacedNo')}
                      </Field>
                    </dl>
                  )}
                  {workOrder.outcome === 'NOT_RESOLVED' && workOrder.tried_note && (
                    <dl><Field label={t('detail.tried')}><span className="whitespace-pre-line font-normal">{workOrder.tried_note}</span></Field></dl>
                  )}
                </div>
              </section>
            )}

            {/* Thiết bị thay từ kho: đã yêu cầu, Quản trị viên đã cấp, đã nhận */}
            {workOrder.replacement && (
              <section className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-charcoal">{t('detail.replacement')}</p>
                <div className="flex flex-col gap-3 rounded-xl border border-warmGray/30 p-3">
                  <ol className="flex flex-col gap-2 border-l-2 border-warmGray/30 pl-3">
                    {replacementSteps(workOrder.replacement).map(step => (
                      <li key={step.key} className="flex flex-col gap-0.5 text-sm">
                        <span className={step.at ? 'font-semibold text-charcoal' : 'text-warmGray'}>{t(step.key)}</span>
                        <span className="text-xs text-warmGray">{step.at ? dateTime(step.at) : NO_VALUE}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="text-sm text-graphite">{replacementLine(workOrder.replacement)}</p>
                  {/* Đã nhận thiết bị: thay thiết bị bằng luồng thay sẵn có ở trang Thiết bị rồi báo xong */}
                  {workOrder.replacement.received_at && workOrder.status === 'IN_PROGRESS' && actor !== 'reader' && (
                    <p className="text-sm text-graphite">
                      {t('detail.replaceHint')} <Link to="/devices" className="font-semibold text-charcoal underline">{t('detail.openDevices')}</Link>
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Phiếu lắp đặt: thiết bị đã đăng ký chưa; đang kiểm tra thì các điều còn thiếu */}
            {workOrder.kind === 'INSTALLATION' && (
              <section className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-charcoal">{t('detail.device')}</p>
                <div className="flex flex-col gap-2 rounded-xl border border-warmGray/30 p-3">
                  <p className="text-sm text-graphite">{workOrder.node_id ? t('detail.deviceRegistered') : t('detail.deviceNotRegistered')}</p>
                  {!workOrder.node_id && actor !== 'reader' && ['OPEN', 'IN_PROGRESS'].includes(workOrder.status) && (
                    <Button size="sm" className="self-start" onClick={() => openDeviceSetup(workOrder)}>{t('detail.registerDevice')}</Button>
                  )}
                </div>
                {workOrder.status === 'VERIFYING' && (
                  <div className="flex flex-col gap-1.5 rounded-xl border border-warmGray/30 p-3 text-sm">
                    <span className="font-semibold text-charcoal">{t('detail.commissionTitle')}</span>
                    {workOrder.commission_check && workOrder.commission_check.missing.length > 0 && (
                      <>
                        <span className="text-xs text-warmGray">{t('detail.commissionChecked', { time: dateTime(workOrder.commission_check.checked_at) })}</span>
                        <ul className="list-disc pl-5 text-graphite">
                          {workOrder.commission_check.missing.map(item => <li key={item}>{item}</li>)}
                        </ul>
                      </>
                    )}
                    <span className="text-xs text-warmGray">{t('detail.commissionWaiting')}</span>
                  </div>
                )}
              </section>
            )}

            {/* checklist của phiếu phòng ngừa và lắp đặt: kết quả, ghi chú, ảnh từng mục */}
            {hasChecklist(workOrder) && (workOrder.checklist ?? []).length > 0 && (
              <section className="flex flex-col gap-3">
                <p className="text-sm font-semibold text-charcoal">{t(workOrder.kind === 'INSTALLATION' ? 'detail.checklistInstallation' : 'detail.checklist')}</p>
                <ol className="flex flex-col gap-2">
                  {(workOrder.checklist ?? []).map((entry, index) => (
                    <li key={`${index}-${entry.item}`} className="flex flex-col gap-1 rounded-xl border border-warmGray/30 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0 break-words text-sm text-charcoal">{index + 1}. {entry.item}</span>
                        {entry.result ? (
                          <Badge tone={CHECKLIST_TONE[entry.result]}>{t(`checklist.${entry.result}`)}</Badge>
                        ) : (
                          <span className="shrink-0 text-xs italic text-warmGray">{t('detail.checklistPending')}</span>
                        )}
                      </div>
                      {entry.note && <p className="whitespace-pre-line break-words text-xs text-graphite">{entry.note}</p>}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-warmGray">
                        {entry.at && <span>{dateTime(entry.at)} · {entry.by_name ?? (entry.by && personNames.get(entry.by)) ?? NO_VALUE}</span>}
                        {entry.photo_url && (
                          <a href={entry.photo_url} target="_blank" rel="noreferrer" className="font-semibold text-charcoal underline">
                            {t('detail.checklistPhoto')}
                          </a>
                        )}
                      </div>
                      {entry.repair_work_order_id && <span className="text-xs font-semibold text-safetyOrange">{t('detail.checklistRepair')}</span>}
                      {canRecordChecklist && (
                        <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1">
                          {/* Phiếu lắp đặt đã đăng ký thiết bị: thiết bị hỏng đi luồng thay thiết bị, backend từ chối Lỗi (409) */}
                          {(workOrder.kind === 'INSTALLATION' && workOrder.node_id ? ['OK'] as const : ['OK', 'DEFECT'] as const).map(result => (
                            <label key={result} className="flex cursor-pointer items-center gap-2 text-sm text-charcoal">
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded accent-charcoal"
                                checked={(draft[index] ?? entry.result) === result}
                                disabled={isSaving}
                                onChange={() => setDraft(previous => toggleDraft(previous, index, result, entry.result))}
                              />
                              {t(`checklist.${result}`)}
                            </label>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
                {canRecordChecklist && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-warmGray">{changes.length > 0 ? t('checklist.unsaved', { n: changes.length }) : t('checklist.hint')}</span>
                    <Button size="sm" disabled={changes.length === 0} loading={isSaving} onClick={requestSave}>{t('checklist.save')}</Button>
                  </div>
                )}
              </section>
            )}

            {/* Kết quả tại nhà: nguyên nhân, việc đã làm, ảnh; huỷ thì lý do huỷ */}
            <section className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-charcoal">{t('detail.record')}</p>
              {workOrder.status === 'CANCELLED' ? (
                <dl className="rounded-xl border border-warmGray/30 p-3">
                  <Field label={t('detail.cancelReason')}>{workOrder.cancel_reason ?? NO_VALUE}</Field>
                </dl>
              ) : workOrder.done_at || workOrder.result ? (
                <div className="flex flex-col gap-3 rounded-xl border border-warmGray/30 p-3">
                  {/* Lắp đặt không có nguyên nhân hỏng; kết quả chỉ có khi đã duyệt */}
                  {workOrder.kind === 'INSTALLATION' ? workOrder.result && (
                    <dl><Field label={t('detail.result')}>{t('result.installed')}</Field></dl>
                  ) : (
                    <dl className="grid grid-cols-2 gap-3">
                      <Field label={t('detail.cause')}>{workOrder.cause ? t(`cause.${workOrder.cause}`) : NO_VALUE}</Field>
                      <Field label={t('detail.result')}>{workOrder.result ? t(`result.${workOrder.result}`) : NO_VALUE}</Field>
                    </dl>
                  )}
                  {workOrder.work_note && (
                    <dl><Field label={t('detail.workNote')}><span className="whitespace-pre-line font-normal">{workOrder.work_note}</span></Field></dl>
                  )}
                  {(workOrder.photo_urls ?? []).length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-xs text-warmGray">{t('detail.photos')}</span>
                      <div className="grid grid-cols-3 gap-2">
                        {(workOrder.photo_urls ?? []).map((url, index) => (
                          <a key={url} href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-warmGray/20">
                            <img src={url} alt={t('detail.photoAlt', { n: index + 1 })} className="aspect-square w-full object-cover" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-warmGray">{t('detail.noRecord')}</p>
              )}
            </section>

            {/* Diễn biến trạng thái, cũ trước */}
            <section className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-charcoal">{t('detail.history')}</p>
              <ol className="flex flex-col gap-2 border-l-2 border-warmGray/30 pl-3">
                {workOrder.history.map(entry => {
                  // Trạng thái không đổi là một lần giao lại; không hiện nguyên văn câu hệ thống
                  const isReassign = entry.from === entry.to;
                  const note = entry.by && !isReassign ? entry.note : null;
                  return (
                    <li key={`${entry.at}-${entry.to}`} className="flex flex-col gap-0.5 text-sm">
                      <span className="font-semibold text-charcoal">{isReassign ? t('action.reassign') : t(`status.${entry.to}`)}</span>
                      <span className="text-xs text-warmGray">
                        {dateTime(entry.at)} · {entry.by ? entry.by_name ?? personNames.get(entry.by) ?? NO_VALUE : t('detail.system')}
                      </span>
                      {note && <span className="text-xs text-graphite">{t('detail.historyNote', { note })}</span>}
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}
      </div>

      {/* Phiếu bảo trì chưa đóng không huỷ được: chỉ chủ nhà yến xoá kế hoạch nên chỉ họ thấy lối này */}
      {workOrder && actor === 'owner' && workOrder.kind === 'PREVENTIVE' && ['OPEN', 'IN_PROGRESS'].includes(workOrder.status) && (
        <p className="pt-3 text-xs text-warmGray">
          {t('detail.preventiveHint')} <Link to="/maintenance" className="font-semibold text-charcoal underline">{t('detail.maintenanceLink')}</Link>.
        </p>
      )}

      {/* Phiếu lắp đặt chưa đóng không huỷ riêng được */}
      {workOrder && actor === 'owner' && workOrder.kind === 'INSTALLATION' && ['OPEN', 'IN_PROGRESS', 'WAITING_PARTS'].includes(workOrder.status) && (
        <p className="pt-3 text-xs text-warmGray">{t(workOrder.node_id ? 'detail.installationHintRegistered' : 'detail.installationHint')}</p>
      )}

      {/* Nút thao tác theo trạng thái và người xem (workOrderActions); lắp đặt chưa đăng ký thì khoá báo xong */}
      {workOrder && actions.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-warmGray/15 pt-4">
          {actions.map(action => (
            <Button
              key={action}
              size="sm"
              variant={ACTION_VARIANT[action]}
              disabled={action === 'done' && needsDeviceRegistration(workOrder)}
              onClick={() => onAction(action, workOrder)}
            >
              {t(`action.${action}`)}
            </Button>
          ))}
        </div>
      )}
      <ConfirmModal
        open={isDefectConfirmOpen}
        title={t('checklist.defectConfirmTitle')}
        description={t('checklist.defectConfirmDesc')}
        confirmLabel={t('checklist.defectConfirm')}
        danger
        loading={isSaving}
        onCancel={() => setIsDefectConfirmOpen(false)}
        onConfirm={() => void saveChecklist()}
      />
      <ConfirmModal
        open={isDiscardOpen}
        title={t('checklist.discardTitle')}
        description={t('checklist.discardDesc', { n: changes.length })}
        confirmLabel={t('checklist.discardConfirm')}
        danger
        onCancel={() => setIsDiscardOpen(false)}
        onConfirm={() => { setIsDiscardOpen(false); setDraft({}); onClose(); }}
      />
    </Drawer>
  );
}
