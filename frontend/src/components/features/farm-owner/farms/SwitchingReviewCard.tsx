import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRightIcon, CheckCircleIcon } from '@phosphor-icons/react'
import { Badge, Button, DataTable, DatePicker, LoadError, LoadingSkeleton, type BadgeTone, type DataTableColumn } from '@/components/ui'
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame'
import { onDuration, yesterdayInVietnam } from '@/components/features/farm-owner/farms/relayLogChart'
import { NO_VALUE } from '@/constants/display'
import { relayLogDict, type RelayLogKey } from '@/constants/relayLog.i18n'
import { useExpertDecisionRights } from '@/hooks/domain-expert/useExpertDecisionRights'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useSwitchingReview } from '@/hooks/farm-owner/useAnalytics'
import { cn } from '@/lib/cn'
import { switchingPredictions } from '@/lib/switchingPrediction'
import type { SwitchingReviewRelay } from '@/apis/farm-owner/analytics.api'
import type { CoefficientProposal, CoefficientProposalStatus } from '@/types/expert/reviews.types'

const PROPOSAL_TONE: Record<CoefficientProposalStatus, BadgeTone> = { PROPOSED: 'warning', APPROVED: 'positive', REJECTED: 'critical', SUPERSEDED: 'neutral' }
const COEFFICIENT_KEYS = ['fuzzy_humidity_band', 'fuzzy_temp_band', 'fuzzy_fan_dry_level', 'fuzzy_window_sec'] as const
const PROPOSALS_PATH = '/domain-expert/reviews?tab=proposals'

// Hệ số hiện tại → đề xuất, dự đoán đóng cắt và trạng thái của đề xuất job rà soát mở cho ngày đó
function ProposalSummary({ proposal }: { proposal: CoefficientProposal }) {
  const { t, num, exact } = useTranslation(relayLogDict)
  const navigate = useNavigate()
  const { canEditParameters } = useExpertDecisionRights()
  const keys = COEFFICIENT_KEYS.filter(key => typeof proposal.suggested_values[key] === 'number')
  const predicted = proposal.predicted
  const rows = switchingPredictions(predicted)
  const hasInRange = typeof predicted?.in_range_now === 'number' && typeof predicted?.in_range_suggested === 'number'

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-warmGray/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-charcoal">{t('review.proposalTitle')}</span>
        <Badge tone={PROPOSAL_TONE[proposal.status]}>{t(`proposal.${proposal.status}`)}</Badge>
      </div>
      <ul className="divide-y divide-warmGray/10 rounded-xl bg-warmGray/5 px-3 text-sm">
        {keys.map(key => (
          <li key={key} className="flex items-center justify-between gap-3 py-1.5">
            <span className="min-w-0 truncate text-charcoal">{t(`coef.${key}`)}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="text-warmGray">{typeof proposal.current_values[key] === 'number' ? exact(proposal.current_values[key] as number, 2) : NO_VALUE}</span>
              <ArrowRightIcon size={12} className="text-warmGray" />
              <span className="font-bold text-charcoal">{exact(proposal.suggested_values[key] as number, 2)}</span>
            </span>
          </li>
        ))}
      </ul>
      {(rows.length > 0 || hasInRange) && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="label-caption">{t('review.predicted')}</span>
          {rows.map(row => (
            <span key={row.metric}>{t(`metric.${row.metric}`)}: {num(row.now)} → <strong className="text-charcoal">{num(row.suggested)}</strong></span>
          ))}
          {hasInRange && <span>{t('review.inRange')}: {exact(predicted!.in_range_now!, 1)} % → <strong className="text-charcoal">{exact(predicted!.in_range_suggested!, 1)} %</strong></span>}
        </div>
      )}
      {proposal.status === 'PROPOSED' && (canEditParameters ? (
        <Button variant="secondary" size="sm" className="self-start" onClick={() => navigate(PROPOSALS_PATH)}>{t('review.openProposal')}</Button>
      ) : (
        <p className="text-xs text-warmGray">{t('review.readOnly')}</p>
      ))}
    </div>
  )
}

// Thẻ rà soát đóng cắt một ngày ở đầu tab Nhật ký rơ-le (ANALYTICS-FR-019, BR-48); không sửa hệ số tại đây
export default function SwitchingReviewCard({ zoneId }: { zoneId: string }): JSX.Element {
  const { t, num } = useTranslation(relayLogDict)
  const latest = yesterdayInVietnam()
  const [date, setDate] = useState(latest)
  const review = useSwitchingReview(zoneId, date)
  const data = review.data

  const columns: DataTableColumn<SwitchingReviewRelay>[] = [
    { key: 'device', header: t('review.device'), className: 'w-[16%]', render: row => row.device_id ?? NO_VALUE },
    { key: 'relay', header: t('review.relay'), className: 'w-[12%]', render: row => t(`relay.${row.relay}`) },
    {
      key: 'auto', header: t('review.auto'), className: 'w-[22%]',
      render: row => {
        const ratio = row.budget > 0 ? Math.min(row.auto_switches / row.budget, 1) : 0
        return (
          <div className="flex flex-col gap-1">
            <span className={cn('text-sm font-semibold', row.over_budget ? 'text-alertRed' : 'text-charcoal')}>{num(row.auto_switches)} / {num(row.budget)}</span>
            <div className="h-1.5 w-full rounded-full bg-warmGray/15">
              <div className={cn('h-1.5 rounded-full', row.over_budget ? 'bg-alertRed' : 'bg-accent-600')} style={{ width: `${ratio * 100}%` }} />
            </div>
          </div>
        )
      },
    },
    {
      key: 'changes', header: t('review.changes'), className: 'w-[26%]',
      render: row => {
        const notCounted = row.switches - row.auto_switches
        return (
          <div className="flex flex-col gap-0.5 text-sm">
            <span className="font-semibold text-charcoal">{num(row.switches)}</span>
            <span className="text-xs text-warmGray">
              {Object.entries(row.by_cause).filter(([, count]) => (count ?? 0) > 0).map(([cause, count]) => `${t(`cause.${cause}` as RelayLogKey)} ${num(count ?? 0)}`).join(' · ')}
            </span>
            {notCounted > 0 && <span className="text-xs text-warmGray">{t('review.notCounted', { n: num(notCounted) })}</span>}
          </div>
        )
      },
    },
    { key: 'on', header: t('review.onTime'), className: 'w-[14%] whitespace-nowrap', render: row => t('review.onValue', onDuration(row.on_sec)) },
    {
      key: 'short', header: t('review.shortCycles'), className: 'w-[10%]',
      render: row => <span className={row.short_cycles > 0 ? 'font-semibold text-orange-800' : undefined}>{num(row.short_cycles)}</span>,
    },
  ]

  return (
    <FarmFrame
      title={t('review.title')}
      help={t('review.help')}
      action={<div className="w-44"><DatePicker id="switching-review-date" label={t('review.date')} value={date} max={latest} onChange={value => { if (value) setDate(value) }} /></div>}
    >
      {review.isLoading && <LoadingSkeleton count={2} className="h-12 w-full" />}
      {review.isError && <LoadError title={t('review.loadError')} error={review.error} onRetry={() => void review.refetch()} />}
      {data && (
        <div className="flex flex-col gap-4">
          {data.relays.length === 0 ? (
            <p className="text-sm text-warmGray">{t('review.empty')}</p>
          ) : (
            <DataTable columns={columns} rows={data.relays} getRowKey={row => `${row.node_id}-${row.relay}`} />
          )}
          {!data.needs_review && data.relays.length > 0 && (
            <p className="flex items-center gap-2 text-sm text-accent-900">
              <CheckCircleIcon size={16} weight="fill" />
              {data.reason ?? t('review.allWithin')}
            </p>
          )}
          {data.needs_review && data.proposal && <ProposalSummary proposal={data.proposal} />}
          {data.needs_review && !data.proposal && data.reason && <p className="text-sm text-graphite">{data.reason}</p>}
        </div>
      )}
    </FarmFrame>
  )
}
