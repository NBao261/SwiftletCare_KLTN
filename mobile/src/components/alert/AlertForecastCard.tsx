import { StyleSheet } from 'react-native'
import { ForecastChart } from '@/components/analytics/ForecastChart'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useForecast } from '@/hooks/analytics/useForecast'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Alert } from '@/types'
import { describeLatestForecast, getForecastMetric } from '@/utils/alertDetail.utils'
import { t } from '@/utils/i18n.utils'
import { getMetricLabel, getMetricUnit } from '@/utils/label.utils'

// Phần đã đo trên biểu đồ: 24 điểm 5 phút = 2 giờ, như web
const MEASURED_POINTS = 24

interface AlertForecastCardProps {
  alert: Alert
  // Chỉ tải sau khi màn chi tiết mở xong
  enabled: boolean
}

// Dự báo mới nhất của Zone trong chi tiết cảnh báo "Sắp vượt ngưỡng" còn mở (ALERT-FR-011, G-41), như web: câu nói còn vượt hay
// không, biểu đồ 2 giờ đã đo và 60 phút tới kèm dải ngưỡng, và điều dự báo dựa vào
export function AlertForecastCard({ alert, enabled }: AlertForecastCardProps) {
  const palette = usePalette()
  const query = useForecast(alert.zone_id ?? '', enabled)
  const metric = getForecastMetric(alert)
  const forecast = query.data?.[metric]

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Dự báo 60 phút tới')}
      </Text>
      {query.data && forecast && <Text variant="body">{describeLatestForecast(metric, query.data.predicted)}</Text>}
      <ForecastChart
        title={getMetricLabel(metric)}
        unit={getMetricUnit(metric)}
        forecast={forecast}
        bounds={query.data?.thresholds[metric] ?? {}}
        isLoading={query.isLoading || !enabled}
        isError={query.isError}
        onRetry={() => query.refetch()}
        measuredPoints={MEASURED_POINTS}
      />
      <Text variant="small" color={palette.textSecondary}>
        {t(
          'Dự báo chỉ dựa vào số đo trong nhà 6 giờ qua và giả định không có gì thay đổi. Máy tự bật phun sương, quạt khi gần ngưỡng nên nhiều lần số đo sẽ không vượt thật.',
        )}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
})
