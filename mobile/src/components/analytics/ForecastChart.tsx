import { StyleSheet, View } from 'react-native'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { MetricLineChart, type LineSeries } from '@/components/charts/MetricLineChart'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { MetricForecast } from '@/types'
import { getAxisBounds } from '@/utils/analytics.utils'
import { formatVietnamTime } from '@/utils/date.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

const DECIMALS = 1

interface ForecastChartProps {
  title: string
  unit: string
  forecast: MetricForecast | null | undefined
  bounds: { min?: number; max?: number }
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  // Số điểm đã đo hiện trên biểu đồ, tính từ điểm mới nhất; không truyền thì hiện hết (6 giờ)
  measuredPoints?: number
}

// Sai số dạng ±x kèm đơn vị
function formatError(value: number | null, unit: string): string {
  return value === null ? '_' : `±${formatDecimal(value, DECIMALS)}${unit}`
}

// Biểu đồ dự báo của một chỉ số (ANALYTICS-FR-009): nét liền là số đã đo, nét đứt nối tiếp là 60 phút dự báo, kèm dải ngưỡng và sai
// số kiểm lại. Dùng ở mục Dự báo của Phân tích và chi tiết cảnh báo "Sắp vượt ngưỡng"
export function ForecastChart({
  title,
  unit,
  forecast,
  bounds,
  isLoading,
  isError,
  onRetry,
  measuredPoints,
}: ForecastChartProps) {
  const palette = usePalette()
  const measured = forecast?.history ?? []
  const history = measuredPoints ? measured.slice(-measuredPoints) : measured
  const lastTime = history.at(-1)?.timestamp ?? ''
  const ahead = (forecast?.forecast ?? []).filter(point => point.timestamp > lastTime)
  const times = [...history.map(point => point.timestamp), ...ahead.map(point => point.timestamp)]
  const lastIndex = history.length - 1
  const series: LineSeries[] = [
    {
      key: 'measured',
      label: t('Đã đo'),
      color: palette.houseHealthy,
      values: times.map((_time, index) => (index <= lastIndex ? history[index].value : null)),
    },
    {
      key: 'forecast',
      label: t('Dự báo'),
      color: palette.houseHealthy,
      isDashed: true,
      // Nét đứt bắt đầu từ số đo cuối để hai nét liền nhau
      values: times.map((_time, index) =>
        index === lastIndex ? history[index].value : index > lastIndex ? ahead[index - lastIndex - 1].value : null,
      ),
    },
  ]
  const allValues = series.flatMap(line => line.values)

  return (
    <View style={styles.chart}>
      <ChartFrame
        title={title}
        summary={t('{metric}: dự báo 60 phút tới', { metric: title })}
        isLoading={isLoading}
        isError={isError}
        isEmpty={!forecast || history.length === 0}
        onRetry={onRetry}
        emptyMessage={t(
          'Chưa đủ dữ liệu để dự báo. Cần ít nhất 2 giờ dữ liệu liên tục và thiết bị còn gửi trong 15 phút gần nhất.',
        )}
        legend={[
          { label: t('Đã đo'), color: palette.houseHealthy },
          { label: t('Dự báo'), color: palette.houseHealthy, isDashed: true },
        ]}
      >
        {width => (
          <MetricLineChart
            width={width}
            height={CHART_HEIGHT}
            times={times}
            formatTime={formatVietnamTime}
            series={series}
            bounds={bounds}
            axis={getAxisBounds(allValues, [bounds.min, bounds.max])}
            decimals={DECIMALS}
            unit={unit}
          />
        )}
      </ChartFrame>
      {forecast && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Dự báo lệch trung bình {a} sau 30 phút, {b} sau 60 phút (đối chiếu với số đo thật)', {
            a: formatError(forecast.mae30, unit),
            b: formatError(forecast.mae60, unit),
          })}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  chart: { gap: Spacing.sm },
})
