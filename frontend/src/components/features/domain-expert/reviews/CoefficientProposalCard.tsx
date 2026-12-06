// CoefficientProposalCard.tsx: Thẻ đề xuất hệ số mờ của Chủ nhà yến hoặc của rà soát đóng cắt

import { useState } from 'react';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { formatDateTime, formatExactNumber, formatStandardDate } from '@/lib/i18n';
import { useLanguageStore } from '@/stores/languageStore';
import { switchingPredictions, type SwitchingMetric } from '@/lib/switchingPrediction';
import { useAllZones } from '@/hooks/shared/useFarms';
import ProposalRejectModal from './ProposalRejectModal';
import type {
  CoefficientProposal,
  CoefficientProposalStatus,
} from '@/types/expert/reviews.types';
import { t, translated } from '@/i18n';

interface CoefficientProposalCardProps {
  proposal: CoefficientProposal;
  onApprove: (proposalId: string) => Promise<void>;
  onReject: (proposalId: string, note: string) => Promise<boolean>;
  isProcessing?: boolean;
  // Không có quyền quyết: chỉ xem (chuyên gia, hoặc Chủ nhà yến khi trang trại chưa có chuyên gia, mới quyết)
  readOnly?: boolean;
}

const STATUS_TONE: Record<CoefficientProposalStatus, { label: string; tone: BadgeTone }> = {
  PROPOSED: { label: 'Chờ duyệt', tone: 'warning' },
  APPROVED: { label: 'Đã duyệt và áp dụng', tone: 'positive' },
  REJECTED: { label: 'Đã từ chối', tone: 'critical' },
  SUPERSEDED: { label: 'Đã bị thay thế', tone: 'neutral' },
};

const FUZZY_LABELS: Record<string, string> = translated({
  fuzzy_humidity_band: 'Dải biên độ ẩm (%RH)',
  fuzzy_temp_band: 'Dải biên nhiệt độ (°C)',
  fuzzy_fan_dry_level: 'Mức quạt khử ẩm (%)',
  fuzzy_window_sec: 'Chu kỳ điều khiển (giây)',
  fuzzy_input_filter: 'Lọc nhiễu số đo',
});

// Tên chỉ số đóng cắt trong khối dự đoán
const SWITCHING_LABELS: Record<SwitchingMetric, string> = translated({
  switchesMisting: 'Lần đóng cắt phun sương mỗi ngày',
  switchesVentilation: 'Lần đóng cắt quạt mỗi ngày',
  shortCycles: 'Chu kỳ ngắn',
});

// Số theo ngôn ngữ đang chọn: "74,3" ở tiếng Việt, "74.3" ở tiếng Anh
const num = (value: number, digits = 2): string => formatExactNumber(value, useLanguageStore.getState().lang, digits);

// Định dạng giá trị hệ số mờ hiển thị
export function formatFuzzyProposalValue(keyOrValue: unknown, optionalValue?: unknown): string {
  let key: string | undefined;
  let value: unknown;

  if (optionalValue !== undefined) {
    key = typeof keyOrValue === 'string' ? keyOrValue : undefined;
    value = optionalValue;
  } else {
    value = keyOrValue;
  }

  if (value === undefined || value === null) return '—';
  if (typeof value === 'boolean') return value ? t('Bật') : t('Tắt');
  if (typeof value === 'number' && key) {
    if (key.includes('humidity') || key.includes('level')) return `${num(value)} %`;
    if (key.includes('temp')) return `${num(value)} °C`;
    if (key.includes('sec') || key.includes('window')) return `${num(value)} s`;
  }
  return typeof value === 'number' ? num(value) : String(value);
}

// Thẻ đề xuất hệ số mờ của Farm Owner: tên và trạng thái, Zone · người gửi · giờ, từng hệ số hiện tại → đề xuất, dự báo tác động
export default function CoefficientProposalCard({
  proposal,
  onApprove,
  onReject,
  isProcessing = false,
  readOnly = false,
}: CoefficientProposalCardProps): JSX.Element {
  const [showRejectModal, setShowRejectModal] = useState(false);
  const status = STATUS_TONE[proposal.status] || STATUS_TONE.PROPOSED;
  const isPending = proposal.status === 'PROPOSED';

  const { data: allZones } = useAllZones();
  const zoneInfo = allZones?.find(zone => zone._id === proposal.zone_id);

  // Rà soát đóng cắt không có người gửi: ghi Hệ thống
  const isSwitchingReview = proposal.source === 'SWITCHING_REVIEW';
  const authorName =
    typeof proposal.submitted_by === 'object' && proposal.submitted_by?.full_name
      ? proposal.submitted_by.full_name
      : proposal.submitted_by ? t('Chủ nhà yến') : t('Hệ thống');

  const deciderName =
    typeof proposal.decided_by === 'object' && proposal.decided_by?.full_name
      ? proposal.decided_by.full_name
      : t('Chuyên gia');

  const suggestedKeys = Object.keys(proposal.suggested_values || {});

  // Dự báo tác động: mỗi chỉ số một đoạn "tên now% → mới%", ghép thành một dòng
  const predicted = proposal.predicted;
  const predictedParts: string[] = [];
  const pct = (value: number | undefined | null): string => (typeof value === 'number' ? `${num(value, 1)} %` : '—');
  if (predicted?.inRangeSuggested !== undefined) predictedParts.push(`${t('Thời gian trong ngưỡng')} ${pct(predicted.inRangeNow)} → ${pct(predicted.inRangeSuggested)}`);
  if (predicted?.mistingSuggested !== undefined) predictedParts.push(`${t('Tần suất phun sương')} ${pct(predicted.mistingNow)} → ${pct(predicted.mistingSuggested)}`);
  if (predicted?.in_range_pct !== undefined) predictedParts.push(`${t('Thời gian trong ngưỡng')} ${pct(predicted.in_range_pct)}`);
  for (const row of switchingPredictions(predicted)) predictedParts.push(`${SWITCHING_LABELS[row.metric]} ${num(row.now, 0)} → ${num(row.suggested, 0)}`);

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-warmGray/15 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-charcoal">
            {t('Đề xuất hệ số mờ')}
            {isSwitchingReview && <Badge tone="info">{t('Rà soát đóng cắt')}</Badge>}
          </h4>
          <p className="mt-0.5 text-small text-warmGray">
            <span className="font-semibold text-charcoal">{zoneInfo ? `${zoneInfo.farmName} · ${zoneInfo.name}` : t('Zone không xác định')}</span> · {authorName} · {formatDateTime(proposal.created_at)}
          </p>
          {isSwitchingReview && proposal.review_date && (
            <p className="mt-0.5 text-small text-warmGray">{t('Rà soát ngày {{date}}', { date: formatStandardDate(`${proposal.review_date}T12:00:00+07:00`) })}</p>
          )}
        </div>
        <Badge tone={status.tone}>{t(status.label)}</Badge>
      </div>

      {/* Từng hệ số: hiện tại gạch ngang, đề xuất đậm */}
      <ul className="divide-y divide-warmGray/10 rounded-xl bg-warmGray/5 px-3">
        {suggestedKeys.map(key => (
          <li key={key} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate text-charcoal">{FUZZY_LABELS[key] || key}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="text-warmGray line-through">{formatFuzzyProposalValue(key, proposal.current_values?.[key])}</span>
              <ArrowRightIcon size={12} className="text-warmGray" />
              <span className="font-bold text-charcoal">{formatFuzzyProposalValue(key, proposal.suggested_values?.[key])}</span>
            </span>
          </li>
        ))}
      </ul>

      {predictedParts.length > 0 && (
        <p className="text-small text-graphite">
          <span className="font-semibold text-charcoal">{t('Hiệu quả dự kiến')}:</span> {predictedParts.join(' · ')}
        </p>
      )}

      {/* Lý do từ chối hoặc người đã duyệt */}
      {proposal.status === 'REJECTED' && proposal.note && (
        <p className="rounded-xl bg-alertRed/10 px-3 py-2 text-small text-alertRed">
          <span className="font-semibold">{t('Lý do từ chối của chuyên gia ({{name}}):', { name: deciderName })}</span> {proposal.note}
        </p>
      )}
      {proposal.status === 'APPROVED' && proposal.decided_at && (
        <p className="rounded-xl bg-accent-50 px-3 py-2 text-small text-graphite">
          {t('Duyệt và áp dụng bởi')} <strong className="text-charcoal">{deciderName}</strong> · {formatDateTime(proposal.decided_at)}
        </p>
      )}

      {isPending && !readOnly && (
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowRejectModal(true)} disabled={isProcessing}>
            {t('Từ chối đề xuất')}
          </Button>
          <Button type="button" size="sm" onClick={() => onApprove(proposal._id)} loading={isProcessing}>
            {t('Duyệt và áp dụng')}
          </Button>
        </div>
      )}

      {/* Từ chối phải có lý do */}
      <ProposalRejectModal
        isOpen={showRejectModal}
        onClose={() => setShowRejectModal(false)}
        onConfirm={async (note) => {
          const isSuccess = await onReject(proposal._id, note);
          if (isSuccess) setShowRejectModal(false);
        }}
        isSubmitting={isProcessing}
      />
    </div>
  );
}
