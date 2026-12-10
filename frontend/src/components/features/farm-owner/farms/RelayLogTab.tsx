import { useMemo, useState } from 'react'
import { Bar } from 'react-chartjs-2'
import type { Chart as ChartInstance, ChartOptions, Plugin } from 'chart.js'
import { Badge, ChartEmptyFrame, LoadingSkeleton, Pagination, SelectMenu, type BadgeTone } from '@/components/ui'
import ChoiceChips from '@/components/ui/ChoiceChips'
import LoadError from '@/components/ui/LoadError'
import TableEmptyState from '@/components/common/TableEmptyState'
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame'
import SwitchingReviewCard from '@/components/features/farm-owner/farms/SwitchingReviewCard'
import { BAR_MARK, CHART_LEGEND, X_AXIS_TICKS, axisTitle } from '@/components/features/farm-owner/analytics/analytics.constants'
import {
  BUDGET_RELAYS, RELAY_LOG_RANGES, buildRelayChart, groupByVietnamDay, rangeBounds, type BudgetRelay, type RelayChart, type RelayLogRange,
} from '@/components/features/farm-owner/farms/relayLogChart'
import { NO_VALUE } from '@/constants/display'
import { relayLogDict } from '@/constants/relayLog.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useRelayLog, useRelayLogHourly } from '@/hooks/farm-owner/useAnalytics'
import { CHART_COLORS, baseChartOptions, withAlpha } from '@/lib/chartTheme'
import { cn } from '@/lib/cn'
import { formatHourMinute, formatStandardDate } from '@/lib/i18n'
import type { RelayLogEntry, RelayLogHourly } from '@/apis/farm-owner/analytics.api'
import type { RelayChangeCause, RelayName } from '@/types'

const PAGE_SIZE = 20
const RELAYS: RelayName[] = ['misting', 'ventilation', 'speaker']
const CAUSES: RelayChangeCause[] = ['AUTO', 'MANUAL', 'OVERRIDE_END', 'SAFE_STATE', 'MISTING_LATCH']
const OFFLINE_FILL = withAlpha(CHART_COLORS.gray300, 0.45)
const SERIES = [
  { key: 'auto', color: CHART_COLORS.accentOlive },
  { key: 'manual', color: CHART_COLORS.climateOrange },
  { key: 'forced', color: CHART_COLORS.graphite },
] as const

// Dải xám ở giờ mất kết nối (dưới cột) và đường nét đứt mức trung bình cho phép mỗi giờ (trên cột)
function relayBackdropPlugin(offline: string[][], average: number): Plugin<'bar'> {
  return {
    id: 'relayBackdrop',
    beforeDatasetsDraw(chart: ChartInstance<'bar'>) {
      const { ctx, chartArea, scales } = chart
      if (!chartArea || !scales.x) return
      const width = (chartArea.right - chartArea.left) / Math.max(offline.length, 1)
      ctx.save()
      ctx.fillStyle = OFFLINE_FILL
      offline.forEach((devices, index) => {
        if (devices.length > 0) ctx.fillRect(scales.x.getPixelForValue(index) - width / 2, chartArea.top, width, chartArea.bottom - chartArea.top)
      })
      ctx.restore()
    },
    afterDatasetsDraw(chart: ChartInstance<'bar'>) {
      const { ctx, chartArea, scales } = chart
      if (!chartArea || !scales.y) return
      const y = scales.y.getPixelForValue(average)
      if (y < chartArea.top || y > chartArea.bottom) return
      ctx.save()
      ctx.strokeStyle = CHART_COLORS.warmGray
      ctx.setLineDash([5, 4])
      ctx.beginPath()
      ctx.moveTo(chartArea.left, y)
      ctx.lineTo(chartArea.right, y)
      ctx.stroke()
      ctx.restore()
    },
  }
}

// Một biểu đồ cột chồng cho một relay có hạn mức
function RelayHourlyChart({ relay, chart, budgetPerDay }: { relay: BudgetRelay; chart: RelayChart; budgetPerDay: number }) {
  const { t, num } = useTranslation(relayLogDict)
  const series = chart.series[relay]
  const average = budgetPerDay / 24
  // Khoảng hơn 24 giờ thì thêm ngày vào nhãn giờ
  const labels = useMemo(() => chart.slots.map(slot => (
    chart.days > 1.05 ? `${formatStandardDate(slot).slice(0, 5)} ${formatHourMinute(slot)}` : formatHourMinute(slot)
  )), [chart.slots, chart.days])

  const data = useMemo(() => ({
    labels,
    datasets: SERIES.map(item => ({
      label: t(`chart.${item.key}`), data: series[item.key], backgroundColor: item.color, stack: 'changes', ...BAR_MARK,
    })),
  }), [labels, series, t])

  const options = useMemo(() => ({
    ...baseChartOptions,
    plugins: {
      ...baseChartOptions.plugins,
      legend: CHART_LEGEND,
      tooltip: {
        ...baseChartOptions.plugins.tooltip,
        callbacks: {
          footer: (items: Array<{ dataIndex: number }>) => {
            const devices = chart.offline[items[0]?.dataIndex ?? -1] ?? []
            return devices.length > 0 ? t('chart.offlineDevices', { devices: devices.map(id => id || NO_VALUE).join(', ') }) : ''
          },
        },
      },
    },
    scales: {
      x: { ...baseChartOptions.scales.x, stacked: true, ticks: { ...baseChartOptions.scales.x.ticks, ...X_AXIS_TICKS } },
      y: { ...baseChartOptions.scales.y, stacked: true, min: 0, suggestedMax: Math.ceil(average) + 1, ticks: { ...baseChartOptions.scales.y.ticks, precision: 0 }, title: axisTitle(t('chart.axis')) },
    },
  } as ChartOptions<'bar'>), [chart.offline, average, t])

  const plugins = useMemo(() => [relayBackdropPlugin(chart.offline, average)], [chart.offline, average])

  return (
    <div className="flex flex-col gap-2">
      <h4 className="text-sm font-semibold text-charcoal">{t(`relay.${relay}`)}</h4>
      <div className="h-56">
        <Bar data={data} options={options} plugins={plugins} />
      </div>
      <p className="text-xs text-warmGray">
        {t('chart.budgetNote', { auto: num(series.autoTotal), budget: num(Math.round(budgetPerDay * chart.days)) })}
      </p>
    </div>
  )
}

function HourlySection({ hourly }: { hourly: RelayLogHourly }) {
  const { t } = useTranslation(relayLogDict)
  const chart = useMemo(() => buildRelayChart(hourly), [hourly])
  if (hourly.hours.length === 0 && hourly.offline.length === 0) return <ChartEmptyFrame message={t('chart.empty')} className="h-56" />
  return (
    <div className="flex flex-col gap-6">
      {BUDGET_RELAYS.map(relay => <RelayHourlyChart key={relay} relay={relay} chart={chart} budgetPerDay={hourly.budget_per_day[relay]} />)}
      {/* Chú giải của đường trung bình và dải xám (chỉ khi có giờ mất kết nối): Chart.js chỉ tự ghi các cột */}
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-warmGray">
        <span className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed border-warmGray" aria-hidden />{t('chart.average')}</span>
        {chart.offline.some(devices => devices.length > 0) && (
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: OFFLINE_FILL }} aria-hidden />{t('chart.offline')}</span>
        )}
      </div>
    </div>
  )
}

// Nguyên nhân khác tự động mới có màu, để vài lần điều khiển tay hay an toàn nổi lên giữa nhiều lần tự động
const CAUSE_TONE: Record<Exclude<RelayChangeCause, 'AUTO'>, BadgeTone> = {
  MANUAL: 'warning', OVERRIDE_END: 'info', SAFE_STATE: 'critical', MISTING_LATCH: 'critical',
}
// Lúc · Rơ-le · Bật/Tắt · Nguyên nhân · Chi tiết; màn hẹp: giờ bên trái, phần còn lại xếp hai dòng
const ROW_GRID = 'grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 md:grid-cols-[3.5rem_8rem_5rem_9rem_minmax(0,1fr)] md:items-center'

function RelayChangeList({ rows, detailOf }: { rows: RelayLogEntry[]; detailOf: (entry: RelayLogEntry) => string }) {
  const { t } = useTranslation(relayLogDict)
  const groups = useMemo(() => groupByVietnamDay(rows), [rows])
  // Zone chỉ có một bộ điều khiển; chỉ ghi mã khi khoảng này có hơn một (sau khi thay)
  const multipleDevices = useMemo(() => new Set(rows.map(entry => entry.device_id)).size > 1, [rows])

  return (
    <div className="overflow-hidden rounded-2xl border border-warmGray/15 bg-white shadow-card">
      <div className={cn(ROW_GRID, 'label-caption border-b border-warmGray/15 bg-warmGray/5 px-4 py-3 max-md:hidden')}>
        <span>{t('table.at')}</span>
        <span>{t('table.relay')}</span>
        <span>{t('table.state')}</span>
        <span>{t('table.cause')}</span>
        <span>{t('table.detail')}</span>
      </div>
      {groups.map(group => (
        <section key={group.day} aria-label={formatStandardDate(group.entries[0].at)}>
          <h4 className="border-b border-warmGray/10 bg-warmGray/[0.03] px-4 py-2 text-xs font-semibold text-warmGray">
            {group.kind === 'earlier' ? formatStandardDate(group.entries[0].at) : `${t(`day.${group.kind}`)} · ${formatStandardDate(group.entries[0].at)}`}
          </h4>
          <ul className="divide-y divide-warmGray/10">
            {group.entries.map(entry => (
              <li key={entry._id} className={cn(ROW_GRID, 'min-h-12 gap-y-1 px-4 py-3 text-small transition-colors hover:bg-warmGray/5')}>
                <span className="font-semibold tabular-nums text-charcoal">{formatHourMinute(entry.at)}</span>
                {/* Màn hẹp: rơ-le, bật/tắt và nguyên nhân chung một dòng; màn rộng: mỗi thứ một cột */}
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 md:contents">
                  <span className="min-w-0 truncate text-charcoal">
                    {t(`relay.${entry.relay}`)}
                    {multipleDevices && <span className="text-warmGray"> · {entry.device_id ?? NO_VALUE}</span>}
                  </span>
                  <span className={cn('inline-flex items-center gap-1.5', entry.state ? 'font-semibold text-charcoal' : 'text-warmGray')}>
                    <span aria-hidden className={cn('h-2 w-2 rounded-full', entry.state ? 'bg-accent-600' : 'border border-warmGray/60')} />
                    {entry.state ? t('table.on') : t('table.off')}
                  </span>
                  <span>
                    {entry.cause === 'AUTO'
                      ? <span className="text-warmGray">{t('cause.AUTO')}</span>
                      : <Badge tone={CAUSE_TONE[entry.cause]} className="py-0.5">{t(`cause.${entry.cause}`)}</Badge>}
                  </span>
                </div>
                {/* Màn hẹp bỏ dòng chi tiết trống; màn rộng giữ "_" cho thẳng cột */}
                <span className={cn('col-start-2 min-w-0 text-graphite md:col-start-auto', detailOf(entry) === NO_VALUE && 'max-md:hidden')}>{detailOf(entry)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

// Tab Nhật ký relay của Zone: biểu đồ đóng cắt mỗi giờ so hạn mức, bảng từng lần đổi kèm nguyên nhân
export default function RelayLogTab({ zoneId }: { zoneId: string }): JSX.Element {
  const { t, exact } = useTranslation(relayLogDict)
  const [range, setRange] = useState<RelayLogRange>('24h')
  const [relay, setRelay] = useState<RelayName | 'ALL'>('ALL')
  const [cause, setCause] = useState<RelayChangeCause | 'ALL'>('ALL')
  const [page, setPage] = useState(1)
  // Mốc tính một lần mỗi khi đổi khoảng, để query key không đổi theo từng lần vẽ
  const bounds = useMemo(() => rangeBounds(range), [range])

  const hourly = useRelayLogHourly(zoneId, bounds)
  const log = useRelayLog({
    zoneId, ...bounds, page, limit: PAGE_SIZE,
    relay: relay === 'ALL' ? undefined : relay,
    cause: cause === 'ALL' ? undefined : cause,
  })
  const { records: rows, total } = log

  // Đổi khoảng hay bộ lọc thì về trang 1
  function resetPage<T>(setter: (value: T) => void) {
    return (value: T) => { setter(value); setPage(1) }
  }

  function detailOf(entry: RelayLogEntry): string {
    if (entry.cause === 'AUTO') {
      const parts = [
        entry.temperature != null ? `${exact(entry.temperature, 1)} °C` : null,
        entry.humidity != null ? `${exact(entry.humidity, 1)} %` : null,
        entry.demand_pct != null ? t('detail.demand', { value: exact(entry.demand_pct, 0) }) : null,
        entry.relay === 'misting' && entry.compensation_pct
          ? t('detail.compensation', { value: `${entry.compensation_pct > 0 ? '+' : ''}${exact(entry.compensation_pct, 0)}` })
          : null,
      ].filter(Boolean)
      return parts.length > 0 ? parts.join(' · ') : NO_VALUE
    }
    if (entry.cause === 'MANUAL') {
      return entry.override
        ? t('detail.manual', { name: entry.override.by_name || NO_VALUE, time: formatHourMinute(entry.override.expires_at) })
        : NO_VALUE
    }
    if (entry.cause === 'SAFE_STATE') return t('detail.safeState')
    if (entry.cause === 'MISTING_LATCH') return t('detail.mistingLatch')
    return NO_VALUE
  }

  return (
    <div className="flex flex-col gap-6">
      <SwitchingReviewCard zoneId={zoneId} />
      <ChoiceChips
        value={range}
        onChange={resetPage(setRange)}
        ariaLabel={t('range.label')}
        options={RELAY_LOG_RANGES.map(value => ({ value, label: t(`range.${value}`) }))}
      />

      <FarmFrame title={t('chart.title')} help={t('chart.help')}>
        {hourly.isLoading && <LoadingSkeleton count={2} className="h-56 w-full" />}
        {hourly.isError && <LoadError title={t('chart.loadError')} error={hourly.error} onRetry={() => void hourly.refetch()} />}
        {hourly.data && <HourlySection hourly={hourly.data} />}
      </FarmFrame>

      <FarmFrame title={t('table.title')} help={t('table.help')}>
        <div className="flex flex-col gap-3">
          {/* Rơ-le là bộ lọc chính nên để chip; nguyên nhân ít khi đổi nên gọn trong ô chọn */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ChoiceChips
              value={relay}
              onChange={resetPage(setRelay)}
              ariaLabel={t('table.filterRelay')}
              options={[{ value: 'ALL' as const, label: t('relay.all') }, ...RELAYS.map(value => ({ value, label: t(`relay.${value}`) }))]}
            />
            <SelectMenu
              value={cause}
              onChange={resetPage(setCause)}
              ariaLabel={t('table.filterCause')}
              options={[{ value: 'ALL' as const, label: t('cause.all') }, ...CAUSES.map(value => ({ value, label: t(`cause.${value}`) }))]}
            />
          </div>
          {log.isLoading && <LoadingSkeleton count={5} className="h-12 w-full" />}
          {log.isError && <LoadError title={t('table.loadError')} error={log.error} onRetry={() => void log.refetch()} />}
          {!log.isLoading && !log.isError && (rows.length === 0 ? (
            <TableEmptyState title={t('table.emptyTitle')} description={t('table.emptyDesc')} />
          ) : (
            <>
              <RelayChangeList rows={rows} detailOf={detailOf} />
              <Pagination page={page} limit={PAGE_SIZE} total={total} onChange={setPage} variant="full" />
            </>
          ))}
        </div>
      </FarmFrame>
    </div>
  )
}
