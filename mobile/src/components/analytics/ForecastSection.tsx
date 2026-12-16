import { StyleSheet, View } from 'react-native'
import { ForecastChart } from '@/components/analytics/ForecastChart'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useForecast } from '@/hooks/analytics/useForecast'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Thresholds } from '@/types'
import { t } from '@/utils/i18n.utils'

interface ForecastSectionProps {
  zoneId: string
  thresholds?: Thresholds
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
})
