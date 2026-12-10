// ParameterProposalCard.tsx: Thẻ đề xuất sửa tham số từ hiện trường hoặc do cảnh báo giả lặp lại

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, FieldError, Input } from '@/components/ui';
import { formatDateTime } from '@/lib/i18n';
import { alertBreach } from '@/lib/helpers';
import { t, translated } from '@/i18n';
import { PARAMETER_LABELS } from '@/constants/parameterLabels';
import { parameterKeysOf, parameterLimitOf, type ProposalGroup } from '@/constants/tuningLimits';
import { useWorkOrder } from '@/hooks/farm-owner/useWorkOrders';
import {
  filledProposals, proposalValueErrors, type ProposalValueError,
} from '@/validations/common/parameterProposal.validation';
import {
  formatParamValue, REVIEW_STATUS_TONE, reviewPlace, type ReviewPlaces,
} from '@/components/features/domain-expert/reviews/ParameterReviewCard';
import ProposalRejectModal from '@/components/features/domain-expert/reviews/ProposalRejectModal';
import type { FalseAlertEvidence, ParameterReview, ParameterReviewSource } from '@/types/expert/reviews.types';
import type { Alert } from '@/types';

interface ParameterProposalCardProps {
  review: ParameterReview;
  places: ReviewPlaces;
  // Chỉ chuyên gia
  canDecide: boolean;
  onApply: (reviewId: string, values: Record<string, number>) => Promise<void>;
  onReject: (reviewId: string, note: string) => Promise<boolean>;
  isProcessing?: boolean;
}

const GROUP_TITLE: Record<ProposalGroup, string> = translated({
  thresholds: 'Đề xuất sửa ngưỡng môi trường',
  detection: 'Đề xuất sửa tham số phát hiện',
  return_rate_drop: 'Đề xuất sửa mức giảm tỷ lệ chim về',
});

const SOURCE_LABEL: Record<ParameterReviewSource, string> = translated({
  // Chủ nhà yến không còn đề xuất tham số (từ 09/12/2026); nhãn chỉ cho đề xuất cũ
  OWNER: 'Chủ nhà yến (đề xuất cũ)',
  TECHNICIAN: 'Kỹ thuật viên',
  FALSE_ALERT_REVIEW: 'Hệ thống, cảnh báo giả lặp lại',
});

const FALSE_BY_LABEL: Record<NonNullable<FalseAlertEvidence['false_by']>, string> = translated({
  REJECTED: 'Chuyên gia từ chối',
  NOTHING_UNUSUAL: 'Kiểm tại chỗ không thấy bất thường',
  FALSE_ALERT: 'Kỹ thuật viên báo động giả',
});

const ERROR_TEXT: Record<ProposalValueError, string> = translated({
  number: 'Nhập một số hợp lệ',
  range: 'Ngoài khoảng cho phép',
});

// Giá trị đang chạy dạng số, để kiểm cặp tối thiểu, tối đa
function numericValues(values: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'number')) as Record<string, number>;
}

// Số đo lúc cảnh báo: chỉ các khoá đã có nhãn
function readingText(reading: FalseAlertEvidence['reading']): string {
  // Cảnh báo vượt ngưỡng: backend gửi details { metric, observed, threshold }
  const breach = alertBreach({ details: reading ?? undefined, metadata: undefined } as Pick<Alert, 'details' | 'metadata'>);
  if (breach) return t('Đo được {{value}} {{unit}}, ngưỡng {{limit}} {{unit}}', { value: breach.value, limit: breach.limit, unit: breach.unit });
  return Object.entries(reading ?? {})
    .filter(([key, value]) => PARAMETER_LABELS[key] && typeof value === 'number')
    .map(([key, value]) => `${PARAMETER_LABELS[key]}: ${String(value)}`)
    .join(' · ');
}

// Thẻ một đề xuất: nguồn, bằng chứng, bảng hiện tại → mới sửa được, áp dụng hoặc bác
export default function ParameterProposalCard({
  review,
  places,
  canDecide,
  onApply,
  onReject,
  isProcessing = false,
}: ParameterProposalCardProps): JSX.Element {
  const group = review.group as ProposalGroup;
  const isPending = review.status === 'PROPOSED';
  const status = REVIEW_STATUS_TONE[review.status] ?? REVIEW_STATUS_TONE.PROPOSED;
  const current = useMemo(() => numericValues(review.old_values ?? {}), [review.old_values]);
  // Đề xuất có số thì chỉ hiện các khoá đó; đề xuất do cảnh báo giả không có số nên hiện cả nhóm
  const keys = useMemo(() => {
    const proposedKeys = Object.keys(review.new_values ?? {});
    return proposedKeys.length > 0 ? proposedKeys : parameterKeysOf(group);
  }, [review.new_values, group]);

  // Ô giá trị mới: điền sẵn số đề xuất, không có thì giá trị hiện tại
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(keys.map(key => {
    const initial = review.new_values?.[key] ?? review.old_values?.[key];
    return [key, initial === undefined || initial === null ? '' : String(initial)];
  })));
  const [isRejectOpen, setIsRejectOpen] = useState(false);

  const errors = useMemo(() => proposalValueErrors(values, group, current), [values, group, current]);
  // Chỉ gửi các khoá khác giá trị hiện tại
  const changed = useMemo(() => {
    const result: Record<string, number> = {};
    for (const [key, value] of filledProposals(values)) {
      if (!Number.isNaN(value) && value !== current[key]) result[key] = value;
    }
    return result;
  }, [values, current]);
  const canApply = Object.keys(changed).length > 0 && Object.keys(errors).length === 0;

  const { data: workOrder } = useWorkOrder(review.work_order_id ?? null);
  const measuredValue = workOrder?.false_alert?.measured_value;
  const evidence = review.evidence ?? [];
  // Danh sách chỉ trả mã người (không populate): chỉ hiện tên khi có, nguồn đã nói ai gửi
  const authorName = typeof review.changed_by === 'object' && review.changed_by?.full_name ? review.changed_by.full_name : null;
  const deciderName = typeof review.reviewed_by === 'object' && review.reviewed_by?.full_name ? review.reviewed_by.full_name : null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-warmGray/15 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-charcoal">{GROUP_TITLE[group] ?? t('Đề xuất sửa tham số')}</h4>
          <p className="mt-0.5 text-small text-warmGray">
            <span className="font-semibold text-charcoal">{reviewPlace(review, places)}</span>
            {review.source && <> · {SOURCE_LABEL[review.source]}</>}{authorName && <> · {authorName}</>} · {formatDateTime(review.created_at)}
          </p>
        </div>
        <Badge tone={status.tone}>{t(status.label)}</Badge>
      </div>

      {review.source === 'FALSE_ALERT_REVIEW' && (
        <p className="text-small text-graphite">{t('Nhiều cảnh báo của nhóm này được kết luận là giả. Xem lại tham số.')}</p>
      )}

      {/* Bằng chứng: cảnh báo không giả hiện mờ để thấy tỷ lệ */}
      {evidence.length > 0 && (
        <ul className="divide-y divide-warmGray/10 rounded-xl bg-warmGray/5 px-3">
          {evidence.map(item => {
            const reading = readingText(item.reading);
            return (
              <li key={item.alert_id} className={`py-2 text-small ${item.false_by ? 'text-charcoal' : 'text-warmGray'}`}>
                <span className="font-semibold">{formatDateTime(item.at)}</span> · {item.title}
                {' · '}{item.false_by ? FALSE_BY_LABEL[item.false_by] : t('Không kết luận là giả')}
                {reading && <span className="block text-warmGray">{reading}</span>}
              </li>
            );
          })}
        </ul>
      )}

      {/* Nguồn từ phiếu: số đo tại chỗ, ảnh xem trong phiếu */}
      {review.work_order_id && (
        <p className="text-small text-graphite">
          {measuredValue !== undefined && (
            <><span className="font-semibold text-charcoal">{t('Số đo tại chỗ')}:</span> {String(measuredValue)} · </>
          )}
          <Link to="/work-orders" state={{ workOrderId: review.work_order_id }} className="font-semibold text-accent-700 hover:underline">
            {t('Xem phiếu công việc')}
          </Link>
        </p>
      )}

      {/* Bảng tham số: tên · hiện tại · mới (sửa được khi còn chờ quyết định) */}
      <ul className="divide-y divide-warmGray/10 rounded-xl bg-warmGray/5 px-3">
        {keys.map(key => {
          const limit = parameterLimitOf(group, key);
          const inputId = `proposal-${review._id}-${key}`;
          return (
            <li key={key} className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <label htmlFor={inputId} className="min-w-0 text-charcoal">{PARAMETER_LABELS[key] || key}</label>
              <span className="flex shrink-0 items-center gap-2">
                <span className="text-warmGray">{t('Hiện tại')} {formatParamValue(review.old_values?.[key], key)}</span>
                {isPending && canDecide ? (
                  <Input
                    id={inputId}
                    inputMode="decimal"
                    value={values[key] ?? ''}
                    onChange={event => setValues(previous => ({ ...previous, [key]: event.target.value }))}
                    aria-invalid={Boolean(errors[key])}
                    title={limit ? `${limit.min} – ${limit.max}` : undefined}
                    className={`w-28 text-right ${errors[key] ? 'border-alertRed focus:border-alertRed' : ''}`}
                  />
                ) : (
                  <span className="font-bold text-charcoal">{formatParamValue(review.new_values?.[key], key)}</span>
                )}
              </span>
              {errors[key] && (
                <FieldError>{ERROR_TEXT[errors[key]]}{limit ? ` (${limit.min} – ${limit.max})` : ''}</FieldError>
              )}
            </li>
          );
        })}
      </ul>

      {review.status === 'REJECTED' && review.note && (
        <p className="rounded-xl bg-alertRed/10 px-3 py-2 text-small text-alertRed">
          <span className="font-semibold">{deciderName ? t('Lý do từ chối ({{name}}):', { name: deciderName }) : t('Lý do từ chối:')}</span> {review.note}
        </p>
      )}

      {isPending && canDecide && (
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setIsRejectOpen(true)} disabled={isProcessing}>
            {t('Từ chối đề xuất')}
          </Button>
          <Button type="button" size="sm" loading={isProcessing} disabled={!canApply} onClick={() => void onApply(review._id, changed)}>
            {t('Áp dụng')}
          </Button>
        </div>
      )}

      <ProposalRejectModal
        isOpen={isRejectOpen}
        title={t('Từ chối đề xuất sửa tham số')}
        onClose={() => setIsRejectOpen(false)}
        onConfirm={async note => {
          if (await onReject(review._id, note)) setIsRejectOpen(false);
        }}
        isSubmitting={isProcessing}
      />
    </div>
  );
}
