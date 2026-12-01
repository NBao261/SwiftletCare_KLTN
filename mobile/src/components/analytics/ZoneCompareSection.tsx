import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { RangePickerButton } from '@/components/analytics/RangePickerButton'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { ZoneCompareList } from '@/components/analytics/ZoneCompareList'
import { CHART_HEIGHT, ChartFrame, type ChartLegendItem } from '@/components/charts/ChartFrame'
import { MetricLineChart, type LineSeries } from '@/components/charts/MetricLineChart'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useEnvSummaries } from '@/hooks/analytics/useEnvSummaries'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AnalyticsRange } from '@/types'
import { buildEnvLine, getAxisBounds, summarizeValues } from '@/utils/analytics.utils'
import { formatVietnamDayMonthOf, formatVietnamTime } from '@/utils/date.utils'
import { getMetricLabel, getMetricUnit } from '@/utils/label.utils'
import { formatDecimal } from '@/utils/number.utils'
import { METRIC_DECIMALS } from '@/utils/sensorTile.utils'
import type { SensorMetric } from '@/utils/threshold.utils'
import { t } from '@/utils/i18n.utils'

const METRICS: SensorMetric[] = ['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound']
// env/compare nhận tối đa 6 Zone; biểu đồ chồng cũng giữ giới hạn đó (như web)
const MAX_COMPARE_ZONES = 6

interface ZoneCompareSectionProps {
  scope: AnalyticsScope
}

// Giờ cho khoảng ngắn, ngày cho khoảng dài; theo giờ Việt Nam
function getTimeFormatter(range: AnalyticsRange): (isoDate: string) => string {
  return range === '7d' || range === '30d' ? formatVietnamDayMonthOf : formatVietnamTime
}

// Mục "So sánh Zone" của nhóm Môi trường: các Zone của nhà (tối đa 6) chồng lên nhau theo một chỉ số, chạm chú thích để
// ẩn/hiện một Zone; bên dưới là bảng số trung bình như "So sánh giữa các Zone" của web
export function ZoneCompareSection({ scope }: ZoneCompareSectionProps) {
  const palette = usePalette()
  const [hiddenZoneIds, setHiddenZoneIds] = useState<ReadonlySet<string>>(new Set())
  const metric = scope.metric
  const range = scope.range
  const zones = scope.zones.slice(0, MAX_COMPARE_ZONES)
  const zoneIds = zones.map(zone => zone._id)
  const summaries = useEnvSummaries(zoneIds, range, zones.length > 1)
  const unit = getMetricUnit(metric)
  const decimals = METRIC_DECIMALS[metric]
  const seriesColors = [palette.houseHealthy, palette.text, palette.textSecondary]
  const metricLabel = getMetricLabel(metric)

  if (zones.length < 2) return <EmptyState message={t('Nhà chỉ có một Zone, cần ít nhất 2 Zone để so sánh.')} />

  // Trục thời gian chung: mọi mốc của các Zone
  const lines = zones.map(zone => {
    const points = buildEnvLine(summaries.summaryByZone.get(zone._id)?.series ?? [], metric, {})
    return { zone, byTime: new Map(points.map(point => [point.timestamp, point])) }
  })
  const times = [...new Set(lines.flatMap(line => [...line.byTime.keys()]))].sort()
  const series: LineSeries[] = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => !hiddenZoneIds.has(line.zone._id))
    .map(({ line, index }) => ({
      key: line.zone._id,
      label: line.zone.name,
      color: seriesColors[index % seriesColors.length],
      // Zone thứ 4 trở đi dùng lại màu với nét đứt để vẫn phân biệt được
      isDashed: index >= seriesColors.length,
      values: times.map(time => line.byTime.get(time)?.value ?? null),
    }))
  const firstSummary = summarizeValues(series[0]?.values ?? [])
  const legend: ChartLegendItem[] = lines.map((line, index) => ({
    label: line.zone.name,
    color: seriesColors[index % seriesColors.length],
    isDashed: index >= seriesColors.length,
    isHidden: hiddenZoneIds.has(line.zone._id),
    onPress: () =>
      setHiddenZoneIds(current => {
        const next = new Set(current)
        if (next.has(line.zone._id)) next.delete(line.zone._id)
        // Giữ ít nhất một đường: không ẩn Zone cuối cùng còn hiện
        else if (next.size < lines.length - 1) next.add(line.zone._id)
        return next
      }),
  }))

  return (
    <View style={styles.stack}>
      <Card style={styles.card}>
        <SectionHeader
          title={t('{metric} các Zone', { metric: metricLabel })}
          subtitle={t('Chạm tên Zone ở chú thích để ẩn hoặc hiện đường của Zone đó.')}
          action={<RangePickerButton scope={scope} />}
        />
        <ChoiceChips
          options={METRICS.map(item => ({ id: item, label: getMetricLabel(item) }))}
          selectedId={metric}
          onSelect={scope.selectMetric}
          placement="card"
          accessibilityLabel={t('Chọn chỉ số')}
        />
        <ChartFrame
          summary={
            firstSummary
              ? t('{metric}: thấp nhất {min}, cao nhất {max}', {
                  metric: metricLabel,
                  min: `${formatDecimal(firstSummary.min, decimals)}${unit}`,
                  max: `${formatDecimal(firstSummary.max, decimals)}${unit}`,
                })
              : metricLabel
          }
          isLoading={summaries.isLoading}
          isError={summaries.isError}
          isEmpty={times.length === 0 || series.length === 0}
          isFetching={summaries.isFetching && !summaries.isLoading}
          onRetry={() => summaries.refetch()}
          emptyAction={range !== '30d' ? { label: t('Xem 30 ngày'), onPress: () => scope.selectRange('30d') } : undefined}
          legend={legend}
        >
          {width => (
            <MetricLineChart
              width={width}
              height={CHART_HEIGHT}
              times={times}
              formatTime={getTimeFormatter(range)}
              series={series}
              axis={getAxisBounds(series.flatMap(line => line.values), [])}
              decimals={decimals}
              unit={unit}
            />
          )}
        </ChartFrame>
        {(metric === 'nh3' || metric === 'co2') && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Ngưỡng cảnh báo tạm thời, không điều khiển quạt.')}
          </Text>
        )}
      </Card>
      <ZoneCompareList zoneIds={zoneIds} range={range} />
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.md },
  card: { gap: Spacing.md },
})
