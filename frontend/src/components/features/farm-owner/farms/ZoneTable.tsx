import { CaretRightIcon, WarningIcon } from '@phosphor-icons/react'
import TableEmptyState from '@/components/common/TableEmptyState'
import { useTranslation } from '@/hooks/common/useTranslation'
import { farmDict } from '@/constants/farmStructure.i18n'
import { METRIC_BY_KEY } from '@/components/features/farm-owner/farms/farmStructure.constants'
import type { MetricKey, ZoneNode } from '@/components/features/farm-owner/farms/farmStructure'
import { NO_VALUE } from '@/constants/display'
import { cn } from '@/lib/cn'

// 3 chỉ số chính ở thẻ Zone; đủ 6 chỉ số ở trang chi tiết Zone
const CARD_METRICS: MetricKey[] = ['temperature', 'humidity', 'nh3']

interface ZoneTableProps {
  zones: ZoneNode[]
  loadingMetrics: boolean
  onOpen: (node: ZoneNode) => void
}

// Zone của 1 nhà dạng lưới thẻ (mỗi nhà chỉ vài Zone): tên, tình trạng, 3 chỉ số chính, thiết bị online; bấm cả thẻ để mở
export default function ZoneTable({ zones, loadingMetrics, onOpen }: ZoneTableProps) {
  const { t, num } = useTranslation(farmDict)

  if (zones.length === 0) {
    return (
      <div className="flex min-h-72 items-center justify-center rounded-2xl border border-dashed border-warmGray/30">
        <TableEmptyState title={t('house.noZone')} description={t('house.noZoneDesc')} />
      </div>
    )
  }

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {zones.map(node => {
        const floorLabel = t('zone.floor', { n: node.zone.floor })
        const worst = node.breaches[0]
        const breachText = worst && t(worst.direction === 'high' ? 'zone.over' : 'zone.under', { metric: t(METRIC_BY_KEY[worst.metric].labelKey) })
        const { online, total } = node.counts
        return (
          <li key={node.zone._id}>
            <button
              type="button"
              onClick={() => onOpen(node)}
              className={cn(
                'flex h-full w-full flex-col gap-4 rounded-2xl border bg-white p-4 text-left shadow-card transition-colors hover:border-charcoal/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal',
                worst ? 'border-safetyOrange/40' : 'border-warmGray/15',
              )}
            >
              {/* Đầu thẻ: tên Zone, tầng (không lặp khi tên đã là "Tầng N") và tình trạng */}
              <span className="flex w-full items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-body font-semibold text-charcoal">{node.zone.name}</span>
                  <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-small text-warmGray">
                    {node.zone.name.trim() !== floorLabel && <span>{floorLabel} ·</span>}
                    {breachText ? (
                      <span className="flex min-w-0 items-center gap-1 font-semibold text-safetyOrange">
                        <WarningIcon size={14} weight="fill" className="shrink-0" />
                        <span className="truncate">{breachText}</span>
                      </span>
                    ) : node.metrics ? (
                      <span className="flex items-center gap-1.5 font-semibold text-charcoal">
                        <span className="h-2 w-2 shrink-0 rounded-full bg-accent-600" />
                        {t('health.normal')}
                      </span>
                    ) : (
                      <span>{loadingMetrics ? '…' : t('zone.noSignal')}</span>
                    )}
                  </span>
                </span>
                <CaretRightIcon size={16} weight="bold" aria-hidden className="mt-1 shrink-0 text-warmGray" />
              </span>

              {/* 3 chỉ số chính, số vượt ngưỡng tô cam */}
              <span className="grid w-full grid-cols-3 gap-2">
                {CARD_METRICS.map(key => {
                  const meta = METRIC_BY_KEY[key]
                  const value = node.metrics?.[key]
                  const isOver = node.breaches.some(breach => breach.metric === key)
                  return (
                    <span key={key} className={cn('rounded-xl px-2 py-2 sm:px-3', isOver ? 'bg-climateOrange/10' : 'bg-warmGray/5')}>
                      <span className="block truncate text-caption text-warmGray">{t(key === 'temperature' ? 'metric.temperatureShort' : meta.labelKey)}</span>
                      <span className={cn('mt-0.5 block whitespace-nowrap text-body font-bold', value === undefined ? 'text-warmGray' : isOver ? 'text-climateOrange' : 'text-charcoal')}>
                        {value === undefined ? NO_VALUE : num(value, meta.decimals)}
                        {value !== undefined && <span className="ml-1 text-xs font-medium text-warmGray">{meta.unit}</span>}
                      </span>
                    </span>
                  )
                })}
              </span>

              {/* Chân thẻ: thiết bị online, thiếu thiết bị thì cam */}
              <span className="mt-auto flex w-full items-center justify-between gap-3 border-t border-warmGray/10 pt-3 text-small">
                <span className="text-warmGray">{t('table.devices')}</span>
                <span className={cn('font-semibold tabular-nums', total === 0 ? 'text-warmGray' : online < total ? 'text-climateOrange' : 'text-charcoal')}>
                  {total === 0 ? NO_VALUE : `${num(online)}/${num(total)}`}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
