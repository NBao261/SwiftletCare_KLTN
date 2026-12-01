import { StyleSheet, View } from 'react-native'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { MetricLineChart, type LineSeries } from '@/components/charts/MetricLineChart'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useForecast } from '@/hooks/analytics/useForecast'
import { usePalette } from '@/hooks/theme/usePalette'
import type { MetricForecast, Thresholds } from '@/types'
import { getAxisBounds } from '@/utils/analytics.utils'
import { formatVietnamTime } from '@/utils/date.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

const DECIMALS = 1

interface ForecastSectionProps {
  zoneId: string
  thresholds?: Thresholds
}

interface ForecastChartProps {
  title: string
  unit: string
  forecast: MetricForecast | null | undefined
  bounds: { min?: number; max?: number }
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

// Sai số dạng ±x kèm đơn vị
function formatError(value: number | null, unit: string): string {
  return value === null ? '_' : `±${formatDecimal(value, DECIMALS)}${unit}`
}

// Một chỉ số: nét liền là số đã đo 6 giờ qua, nét đứt nối tiếp là 60 phút dự báo
function ForecastChart({ title, unit, forecast, bounds, isLoading, isError, onRetry }: ForecastChartProps) {
  const palette = usePalette()
  const history = forecast?.history ?? []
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
        emptyMessage={t('Chưa đủ dữ liệu để dự báo. Cần ít nhất 2 giờ dữ liệu liên tục và thiết bị còn gửi trong 15 phút gần nhất.')}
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

// Mục "Dự báo" của nhóm Môi trường (ANALYTICS-FR-009, như thẻ "Dự báo 60 phút tới" của web): độ ẩm và nhiệt độ của Zone
// đang chọn, mỗi chỉ số một biểu đồ kèm sai số kiểm lại
export function ForecastSection({ zoneId, thresholds }: ForecastSectionProps) {
  const palette = usePalette()
  const query = useForecast(zoneId, true)
  const shared = { isLoading: query.isLoading, isError: query.isError, onRetry: () => query.refetch() }

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="heading">{t('Dự báo 60 phút tới')}</Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Nét liền là số đã đo trong 6 giờ qua, nét đứt là dự báo. Giúp báo sớm trước khi độ ẩm hoặc nhiệt độ vượt ngưỡng.')}
        </Text>
      </View>
      <ForecastChart
        title={t('Độ ẩm')}
        unit="%"
        forecast={query.data?.humidity}
        bounds={{ min: thresholds?.humidity_min, max: thresholds?.humidity_max }}
        {...shared}
      />
      <ForecastChart
        title={t('Nhiệt độ')}
        unit="°C"
        forecast={query.data?.temperature}
        bounds={{ min: thresholds?.temp_min, max: thresholds?.temp_max }}
        {...shared}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.lg },
  header: { gap: Spacing.xs },
  chart: { gap: Spacing.sm },
})
