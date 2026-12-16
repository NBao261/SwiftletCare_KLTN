import { StyleSheet, View } from 'react-native'
import { RangePickerButton } from '@/components/analytics/RangePickerButton'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { StatStrip, type StatItem } from '@/components/analytics/StatStrip'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { MetricLineChart, type LineSeries } from '@/components/charts/MetricLineChart'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useEnvSummaries } from '@/hooks/analytics/useEnvSummaries'
import { useLatestTelemetryOfZones } from '@/hooks/telemetry/useLatestTelemetryOfZones'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import type { AnalyticsRange, Role, Zone, ZoneThresholdHistoryEntry } from '@/types'
import { alignOutdoorWeather, buildEnvLine, getAxisBounds, OUTDOOR_MIN_SPAN_MS, totalRainfall } from '@/utils/analytics.utils'
import { formatDate, formatElapsed, formatVietnamDayMonthOf, formatVietnamTime } from '@/utils/date.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

const DECIMALS = 1
const CLOCK_INTERVAL_MS = 60 * 1000
// Người đặt ngưỡng, cùng chữ với web
const SETTER_LABELS: Partial<Record<Role, string>> = {
  FARM_OWNER: 'chủ nhà yến',
  DOMAIN_EXPERT: 'chuyên gia',
  FARM_TECHNICIAN: 'kỹ thuật viên',
  ADMIN: 'quản trị viên',
}

interface EnvTrendCardProps {
  scope: AnalyticsScope
  zone: Zone
}

function getTimeFormatter(range: AnalyticsRange): (isoDate: string) => string {
  return range === '7d' || range === '30d' ? formatVietnamDayMonthOf : formatVietnamTime
}

// Số mới nhất khác rỗng của một chuỗi
function lastValue(values: (number | null)[]): number | null {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index]
    if (value !== null) return value
  }
  return null
}

// Ai đặt ngưỡng đang áp: lần đổi mới nhất trong threshold_history, như web; đặt lại về mặc định là ngưỡng mặc định
function getThresholdSourceText(history: ZoneThresholdHistoryEntry[] | undefined): string {
  let last: ZoneThresholdHistoryEntry | undefined
  for (const entry of history ?? []) {
    if (!last || (entry.changed_at ?? '') > (last.changed_at ?? '')) last = entry
  }
  if (!last || last.source === 'RESET_TO_DEFAULT') {
    return t('Ngưỡng mặc định hệ thống. NH3, CO2 là giá trị tạm, chỉ để cảnh báo, chờ chuyên gia đặt.')
  }
  const setter = last.changed_by_role ? SETTER_LABELS[last.changed_by_role] : undefined
  return t('Ngưỡng do {setter} đặt ngày {date}. NH3, CO2 chỉ để cảnh báo.', {
    setter: t(setter ?? 'người dùng'),
    date: last.changed_at ? formatDate(last.changed_at) : '_',
  })
}

interface GasChipProps {
  label: string
  isOver: boolean
}

// Chip số đo khí như web: viền xám khi an toàn, cam khi vượt ngưỡng cảnh báo
function GasChip({ label, isOver }: GasChipProps) {
  const palette = usePalette()
  const color = isOver ? palette.alert : palette.text
  return (
    <View style={[styles.gasChip, { borderColor: isOver ? palette.alert : palette.border }]}>
      <View style={[styles.gasDot, { backgroundColor: isOver ? palette.alert : palette.textSecondary }]} />
      <Text variant="small" color={color}>
        {label}
      </Text>
    </View>
  )
}

// Mục "Theo thời gian" của nhóm Môi trường, như thẻ "Môi trường trong nhà theo thời gian" của web: số khí gần nhất, dải số
// hiện tại trong nhà và ngoài trời, rồi mỗi đại lượng một biểu đồ (trong nhà nét liền, đoạn ngoài ngưỡng cam; ngoài trời nét
// đứt xám; hai vạch ngưỡng an toàn); cuối thẻ là khí NH3, CO2 với vạch mức cảnh báo và số cao nhất trong khoảng, chỉ để theo dõi
export function EnvTrendCard({ scope, zone }: EnvTrendCardProps) {
  const palette = usePalette()
  const now = useNow(CLOCK_INTERVAL_MS)
  const range = scope.range
  const summaries = useEnvSummaries([zone._id], range, true)
  const telemetry = useLatestTelemetryOfZones([zone._id])
  const latest = telemetry.latestByZoneId.get(zone._id)
  const result = summaries.summaryByZone.get(zone._id)
  const thresholds = zone.thresholds
  const temperatureBounds = { min: thresholds.temp_min, max: thresholds.temp_max }
  const humidityBounds = { min: thresholds.humidity_min, max: thresholds.humidity_max }
  const series = result?.series ?? []
  const outdoorPoints = result?.outdoor ?? []
  // Chưa có số đo trong nhà thì trục thời gian theo giờ thời tiết, vẫn thấy ngoài trời
  const times = series.length > 0 ? series.map(point => point.timestamp) : outdoorPoints.map(point => point.timestamp)
  const outdoor = alignOutdoorWeather(times, outdoorPoints, Math.max(result?.bucketMs ?? 0, OUTDOOR_MIN_SPAN_MS))
  const hasOutdoor = outdoor.some(point => point !== null)
  const temperatureLine = buildEnvLine(series, 'temperature', temperatureBounds)
  const humidityLine = buildEnvLine(series, 'humidity', humidityBounds)
  const indoorTemperature = series.length > 0 ? temperatureLine.map(point => point.value) : []
  const indoorHumidity = series.length > 0 ? humidityLine.map(point => point.value) : []
  const outdoorTemperature = outdoor.map(point => point?.temperature ?? null)
  const outdoorHumidity = outdoor.map(point => point?.humidity ?? null)
  // Ô "hiện tại" lấy số đo gần nhất như dòng khí bên trên; chưa có thì lấy điểm cuối của biểu đồ (khoảng 7, 30 ngày là
  // trung bình theo ngày)
  const nowTemperature = latest?.temperature ?? lastValue(indoorTemperature)
  const nowHumidity = latest?.humidity ?? lastValue(indoorHumidity)
  const latestOutdoor = [...outdoorPoints].reverse().find(point => point.temperature !== null || point.humidity !== null)
  const hasChartData = series.length > 0 || outdoorPoints.length > 0
  const rainfall = totalRainfall(outdoorPoints)
  const formatTime = getTimeFormatter(range)

  const buildSeries = (indoor: (number | null)[], outOfRange: boolean[], outdoorValues: (number | null)[]): LineSeries[] => [
    ...(series.length > 0
      ? [{ key: 'indoor', label: t('Trong nhà'), color: palette.houseHealthy, values: indoor, outOfRange }]
      : []),
    ...(hasOutdoor
      ? [{ key: 'outdoor', label: t('Ngoài trời'), color: palette.textSecondary, isDashed: true, values: outdoorValues }]
      : []),
  ]
  const temperatureSeries = buildSeries(
    indoorTemperature,
    temperatureLine.map(point => point.isOutOfRange),
    outdoorTemperature,
  )
  const humiditySeries = buildSeries(
    indoorHumidity,
    humidityLine.map(point => point.isOutOfRange),
    outdoorHumidity,
  )

  // Dòng nhỏ của ô trong nhà: trong hay ngoài ngưỡng an toàn
  const rangeStatus = (value: number | null, bounds: { min: number; max: number }): Pick<StatItem, 'sub' | 'isWarning'> => {
    if (value === null) return { sub: t('Chưa có số đo') }
    const isOutside = value < bounds.min || value > bounds.max
    return { sub: isOutside ? t('Ngoài ngưỡng an toàn') : t('Trong ngưỡng an toàn'), isWarning: isOutside }
  }
  // Dòng nhỏ của ô ngoài trời: lệch bao nhiêu so với trong nhà, lúc nào
  const outdoorHour = latestOutdoor ? t('lúc {time}', { time: formatVietnamTime(latestOutdoor.timestamp) }) : ''
  const relation = (outdoorValue: number | null | undefined, indoor: number | null, unit: string): string => {
    if (outdoorValue === null || outdoorValue === undefined || indoor === null) return outdoorHour
    const gap = outdoorValue - indoor
    const compare =
      Math.abs(gap) < 0.05
        ? t('Bằng trong nhà')
        : t(gap > 0 ? 'Cao hơn trong nhà {value}' : 'Thấp hơn trong nhà {value}', {
            value: `${formatDecimal(Math.abs(gap), DECIMALS)}${unit}`,
          })
    return `${compare} · ${outdoorHour}`
  }
  const formatNumber = (value: number | null | undefined, decimals = DECIMALS) =>
    value === null || value === undefined ? '_' : formatDecimal(value, decimals)
  const nowItems: StatItem[] = [
    {
      label: t('Nhiệt độ trong nhà'),
      value: formatNumber(nowTemperature),
      unit: '°C',
      ...rangeStatus(nowTemperature, temperatureBounds),
    },
    {
      label: t('Nhiệt độ ngoài trời'),
      value: formatNumber(latestOutdoor?.temperature),
      unit: '°C',
      sub: relation(latestOutdoor?.temperature, nowTemperature, '°C'),
    },
    { label: t('Độ ẩm trong nhà'), value: formatNumber(nowHumidity), unit: '%', ...rangeStatus(nowHumidity, humidityBounds) },
    {
      label: t('Độ ẩm ngoài trời'),
      value: formatNumber(latestOutdoor?.humidity, 0),
      unit: '%',
      sub: relation(latestOutdoor?.humidity, nowHumidity, '%'),
    },
  ]

  // Số khí cao nhất của cả khoảng; khoảng chưa có số đo khí nào thì không hiện ô đó
  const formatLimit = (limit: number) => formatDecimal(limit, limit % 1 === 0 ? 0 : 1)
  const getPeakItems = (label: string, value: number | null | undefined, max: number, decimals: number): StatItem[] => {
    if (value === null || value === undefined) return []
    const isOver = value > max
    return [
      {
        label,
        value: formatDecimal(value, decimals),
        unit: 'ppm',
        sub: t(isOver ? 'Vượt ngưỡng cảnh báo {max} ppm' : 'Dưới ngưỡng cảnh báo {max} ppm', { max: formatLimit(max) }),
        isWarning: isOver,
      },
    ]
  }
  const peakItems = [
    ...getPeakItems(t('NH3 cao nhất trong kỳ'), result?.stats?.nh3_max, thresholds.nh3_max, 1),
    ...getPeakItems(t('CO2 cao nhất trong kỳ'), result?.stats?.co2_max, thresholds.co2_max, 0),
  ]

  const legend = [
    ...(series.length > 0 ? [{ label: t('Trong nhà'), color: palette.houseHealthy }] : []),
    ...(hasOutdoor ? [{ label: t('Ngoài trời'), color: palette.textSecondary, isDashed: true }] : []),
    ...(series.length > 0 ? [{ label: t('Ngoài ngưỡng'), color: palette.alert }] : []),
  ]

  const renderChart = (
    title: string,
    unit: string,
    lineSeries: LineSeries[],
    bounds: { min: number; max: number },
    decimals: number,
  ) => (
    <ChartFrame
      title={title}
      summary={t('{metric}: ngưỡng an toàn {min}–{max}{unit}', { metric: title, min: bounds.min, max: bounds.max, unit })}
      headerRight={
        <Text variant="small" color={palette.textSecondary}>
          {t('Ngưỡng {min}–{max}{unit}', {
            min: formatDecimal(bounds.min, bounds.min % 1 === 0 ? 0 : 1),
            max: formatDecimal(bounds.max, bounds.max % 1 === 0 ? 0 : 1),
            unit,
          })}
        </Text>
      }
      isLoading={summaries.isLoading}
      isError={summaries.isError}
      isEmpty={!hasChartData}
      isFetching={summaries.isFetching && !summaries.isLoading}
      onRetry={() => summaries.refetch()}
      emptyMessage={t('Chưa có số đo trong nhà và thời tiết ngoài trời trong khoảng này.')}
      emptyAction={range !== '30d' ? { label: t('Xem 30 ngày'), onPress: () => scope.selectRange('30d') } : undefined}
      legend={legend}
    >
      {width => (
        <MetricLineChart
          width={width}
          height={CHART_HEIGHT}
          times={times}
          formatTime={formatTime}
          series={lineSeries}
          bounds={bounds}
          axis={getAxisBounds(
            lineSeries.flatMap(line => line.values),
            [bounds.min, bounds.max],
          )}
          decimals={decimals}
          unit={unit}
        />
      )}
    </ChartFrame>
  )

  // Biểu đồ một khí: chỉ có mức cảnh báo phía trên, trục từ 0, đoạn vượt mức tô cam (NH3, CO2 không điều khiển quạt)
  const renderGasChart = (gas: 'NH3' | 'CO2', metric: 'nh3' | 'co2', max: number, decimals: number) => {
    const line = buildEnvLine(series, metric, { max })
    const values = line.map(point => point.value)
    const limitText = t('Dưới mức cảnh báo ≤ {max} ppm', { max: formatLimit(max) })
    return (
      <ChartFrame
        title={t('Khí {gas}', { gas })}
        summary={`${t('Khí {gas}', { gas })}: ${limitText}`}
        headerRight={
          <Text variant="small" color={palette.textSecondary}>
            {limitText}
          </Text>
        }
        isLoading={summaries.isLoading}
        isError={summaries.isError}
        isEmpty={values.every(value => value === null)}
        isFetching={summaries.isFetching && !summaries.isLoading}
        onRetry={() => summaries.refetch()}
        emptyMessage={t('Chưa có số đo {gas} trong khoảng này', { gas })}
        legend={[
          { label: t('Trong nhà'), color: palette.houseHealthy },
          { label: t('Ngoài ngưỡng'), color: palette.alert },
        ]}
      >
        {width => (
          <MetricLineChart
            width={width}
            height={CHART_HEIGHT}
            times={series.map(point => point.timestamp)}
            formatTime={formatTime}
            series={[
              { key: metric, label: gas, color: palette.houseHealthy, values, outOfRange: line.map(point => point.isOutOfRange) },
            ]}
            bounds={{ max }}
            axis={{ base: 0, top: getAxisBounds(values, [max]).top }}
            decimals={decimals}
            unit=" ppm"
          />
        )}
      </ChartFrame>
    )
  }

  return (
    <Card style={styles.card}>
      <SectionHeader
        title={t('Môi trường trong nhà theo thời gian')}
        subtitle={t(
          'Nhiệt độ, độ ẩm trong nhà so với thời tiết ngoài trời, và khí NH3, CO2. Đoạn đường cam là lúc số đo ra khỏi ngưỡng an toàn hoặc vượt mức cảnh báo.',
        )}
        action={<RangePickerButton scope={scope} />}
      />
      {latest && (
        <View style={styles.gasRow}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t('Số đo gần nhất {elapsed} trước', { elapsed: formatElapsed(now - Date.parse(latest.timestamp)) })}
          </Text>
          {latest.nh3_ppm !== undefined && (
            <GasChip
              label={t('{gas} {value} ppm · cảnh báo khi > {max} ppm', {
                gas: 'NH3',
                value: formatDecimal(latest.nh3_ppm, 1),
                max: thresholds.nh3_max,
              })}
              isOver={latest.nh3_ppm > thresholds.nh3_max}
            />
          )}
          {latest.co2_ppm !== undefined && (
            <GasChip
              label={t('{gas} {value} ppm · cảnh báo khi > {max} ppm', {
                gas: 'CO2',
                value: formatDecimal(latest.co2_ppm, 0),
                max: thresholds.co2_max,
              })}
              isOver={latest.co2_ppm > thresholds.co2_max}
            />
          )}
        </View>
      )}
      {hasChartData && <StatStrip items={nowItems} />}
      {renderChart(t('Nhiệt độ'), '°C', temperatureSeries, temperatureBounds, DECIMALS)}
      {renderChart(t('Độ ẩm'), '%', humiditySeries, humidityBounds, DECIMALS)}
      {peakItems.length > 0 && <StatStrip items={peakItems} />}
      {renderGasChart('NH3', 'nh3', thresholds.nh3_max, 1)}
      {renderGasChart('CO2', 'co2', thresholds.co2_max, 0)}
      <View style={styles.notes}>
        <Text variant="small" color={palette.textSecondary}>
          {getThresholdSourceText(zone.threshold_history)}
        </Text>
        {result && hasChartData && (
          <Text variant="small" color={palette.textSecondary}>
            {series.length === 0 ? `${t('Chưa có số đo trong nhà trong khoảng này')} · ` : ''}
            {outdoorPoints.length > 0
              ? t(
                  'Nét đứt là thời tiết ngoài trời theo giờ tại toạ độ trang trại, chỉ để đối chiếu · Mưa trong khoảng này: {rain} mm',
                  {
                    rain: rainfall === null ? '_' : formatDecimal(rainfall, 1),
                  },
                )
              : t('Chưa có thời tiết ngoài trời cho khoảng này')}
          </Text>
        )}
        {outdoorPoints.length > 0 && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Dữ liệu thời tiết: Open-Meteo')}
          </Text>
        )}
        <Text variant="small" color={palette.textSecondary}>
          {t('Chạm giữ biểu đồ để xem giá trị và giờ.')}
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.lg },
  gasRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm },
  gasChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  gasDot: { width: 6, height: 6, borderRadius: Radius.full },
  notes: { gap: Spacing.xs },
})
