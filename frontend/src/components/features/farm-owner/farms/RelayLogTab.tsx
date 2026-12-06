import { useMemo, useState } from 'react'
import { Bar } from 'react-chartjs-2'
import type { Chart as ChartInstance, ChartOptions, Plugin } from 'chart.js'
import { ChartEmptyFrame, DataTable, LoadingSkeleton, Pagination, type DataTableColumn } from '@/components/ui'
import ChoiceChips from '@/components/ui/ChoiceChips'
import LoadError from '@/components/ui/LoadError'
import TableEmptyState from '@/components/common/TableEmptyState'
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame'
import SwitchingReviewCard from '@/components/features/farm-owner/farms/SwitchingReviewCard'
import { BAR_MARK, CHART_LEGEND, X_AXIS_TICKS, axisTitle } from '@/components/features/farm-owner/analytics/analytics.constants'
import {
  BUDGET_RELAYS, RELAY_LOG_RANGES, buildRelayChart, rangeBounds, type BudgetRelay, type RelayChart, type RelayLogRange,
} from '@/components/features/farm-owner/farms/relayLogChart'
import { NO_VALUE } from '@/constants/display'
import { relayLogDict } from '@/constants/relayLog.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useRelayLog, useRelayLogHourly } from '@/hooks/farm-owner/useAnalytics'
import { CHART_COLORS, baseChartOptions, withAlpha } from '@/lib/chartTheme'
import { formatDateTime, formatHourMinute, formatStandardDate } from '@/lib/i18n'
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
      {/* Chú giải của đường trung bình và dải xám: Chart.js chỉ tự ghi các cột */}
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-warmGray">
        <span className="flex items-center gap-1.5"><span className="w-5 border-t-2 border-dashed border-warmGray" aria-hidden />{t('chart.average')}</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-gray-300" aria-hidden />{t('chart.offline')}</span>
      </div>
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
  const rows = log.data?.data ?? []
  const total = log.data?.meta?.total ?? 0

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

  const columns: DataTableColumn<RelayLogEntry>[] = [
    { key: 'at', header: t('table.at'), className: 'w-[16%] whitespace-nowrap', render: entry => formatDateTime(entry.at) },
    { key: 'device', header: t('table.device'), className: 'w-[14%]', render: entry => entry.device_id ?? NO_VALUE },
    { key: 'relay', header: t('table.relay'), className: 'w-[12%]', render: entry => t(`relay.${entry.relay}`) },
    { key: 'state', header: t('table.state'), className: 'w-[9%]', render: entry => (entry.state ? t('table.on') : t('table.off')) },
    { key: 'cause', header: t('table.cause'), className: 'w-[15%]', render: entry => t(`cause.${entry.cause}`) },
    { key: 'detail', header: t('table.detail'), className: 'w-[34%]', render: entry => <span className="text-graphite">{detailOf(entry)}</span> },
  ]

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
          <ChoiceChips
            value={relay}
            onChange={resetPage(setRelay)}
            ariaLabel={t('table.filterRelay')}
            options={[{ value: 'ALL' as const, label: t('relay.all') }, ...RELAYS.map(value => ({ value, label: t(`relay.${value}`) }))]}
          />
          <ChoiceChips
            value={cause}
            onChange={resetPage(setCause)}
            ariaLabel={t('table.filterCause')}
            options={[{ value: 'ALL' as const, label: t('cause.all') }, ...CAUSES.map(value => ({ value, label: t(`cause.${value}`) }))]}
          />
          {log.isLoading && <LoadingSkeleton count={5} className="h-12 w-full" />}
          {log.isError && <LoadError title={t('table.loadError')} error={log.error} onRetry={() => void log.refetch()} />}
          {log.data && (rows.length === 0 ? (
            <TableEmptyState title={t('table.emptyTitle')} description={t('table.emptyDesc')} />
          ) : (
            <>
              <DataTable columns={columns} rows={rows} getRowKey={entry => entry._id} />
              <Pagination page={page} limit={PAGE_SIZE} total={total} onChange={setPage} variant="full" />
            </>
          ))}
        </div>
      </FarmFrame>
    </div>
  )
}
