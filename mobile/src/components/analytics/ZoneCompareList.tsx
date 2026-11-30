import { StyleSheet, View } from 'react-native'
import { RetryLine } from '@/components/common/RetryLine'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useEnvCompare } from '@/hooks/analytics/useEnvCompare'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AnalyticsRange, EnvCompareZone } from '@/types'
import { getThresholdBounds, isOutsideBounds } from '@/utils/analytics.utils'
import { formatDecimal } from '@/utils/number.utils'
import type { SensorMetric } from '@/utils/threshold.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROW_HEIGHT = 88
const SKELETON_ROWS = 2

type CompareMetricKey = 'temperature' | 'humidity' | 'nh3_ppm' | 'co2_ppm'

// Bốn số trung bình như bảng so sánh Zone của web, cùng số lẻ và đơn vị
const COMPARE_METRICS: { key: CompareMetricKey; metric: SensorMetric; label: string; unit: string; decimals: number }[] = [
  { key: 'temperature', metric: 'temperature', label: 'Nhiệt độ trung bình', unit: '°C', decimals: 1 },
  { key: 'humidity', metric: 'humidity', label: 'Độ ẩm trung bình', unit: '%', decimals: 1 },
  { key: 'nh3_ppm', metric: 'nh3', label: 'NH3 trung bình', unit: 'ppm', decimals: 1 },
  { key: 'co2_ppm', metric: 'co2', label: 'CO2 trung bình', unit: 'ppm', decimals: 0 },
]

interface ZoneCompareListProps {
  zoneIds: string[]
  range: AnalyticsRange
}

interface ZoneRowProps {
  zone: EnvCompareZone
  isFirst: boolean
}

// Một Zone: tên, lưới 2 cột bốn số trung bình (ngoài ngưỡng của Zone thì tô cam và đậm), số lần đo ngoài ngưỡng
function ZoneRow({ zone, isFirst }: ZoneRowProps) {
  const palette = usePalette()
  const metrics = zone.metrics
  return (
    <View style={[styles.row, !isFirst && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}>
      <Text variant="body" weight="semiBold">
        {zone.zoneName}
      </Text>
      {metrics ? (
        <>
          <View style={styles.grid}>
            {COMPARE_METRICS.map(item => {
              const value = metrics[item.key]
              const isOutside = isOutsideBounds(value, getThresholdBounds(item.metric, zone.thresholds))
              const valueText = value === undefined ? '_' : `${formatDecimal(value, item.decimals)} ${item.unit}`
              return (
                <View
                  key={item.key}
                  style={styles.cell}
                  accessible
                  accessibilityLabel={`${t(item.label)}: ${valueText}${isOutside ? `, ${t('ngoài ngưỡng')}` : ''}`}
                >
                  <Text variant="small" color={palette.textSecondary}>
                    {t(item.label)}
                  </Text>
                  <Text
                    variant="body"
                    weight={isOutside ? 'bold' : 'regular'}
                    color={value === undefined ? palette.textSecondary : isOutside ? palette.alert : palette.text}
                  >
                    {valueText}
                  </Text>
                </View>
              )
            })}
          </View>
          <Text variant="small" color={palette.textSecondary}>
            {t('Lần đo ngoài ngưỡng: {count} trên {total} lần', {
              count: formatDecimal(metrics.anomalyCount, 0),
              total: formatDecimal(metrics.sampleCount, 0),
            })}
          </Text>
        </>
      ) : (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có số đo')}
        </Text>
      )}
    </View>
  )
}

// So sánh các Zone đang chọn bằng số trung bình trong khoảng của chip khoảng (như "So sánh giữa các Zone" của web);
// danh sách dọc thay cho bảng ngang để không phải cuộn ngang trên điện thoại
export function ZoneCompareList({ zoneIds, range }: ZoneCompareListProps) {
  const palette = usePalette()
  const query = useEnvCompare(zoneIds, range, true)
  const zones = query.data?.zones ?? []

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="heading">{t('So sánh giữa các Zone')}</Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Số đo trung bình trong khoảng đã chọn. Số cam là ngoài ngưỡng của Zone.')}
        </Text>
      </View>
      {query.isLoading ? (
        <View style={styles.skeletons}>
          {Array.from({ length: SKELETON_ROWS }, (_item, index) => (
            <Skeleton key={index} width="100%" height={SKELETON_ROW_HEIGHT} radius={Radius.md} delayMs={index * 80} />
          ))}
        </View>
      ) : query.isError ? (
        <RetryLine message={t('Không tải được bảng so sánh')} onRetry={() => query.refetch()} isRetrying={query.isFetching} />
      ) : zones.length === 0 ? (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chưa có số đo')}
        </Text>
      ) : (
        <View style={query.isFetching ? styles.fetching : undefined}>
          {zones.map((zone, index) => (
            <ZoneRow key={zone.zoneId} zone={zone} isFirst={index === 0} />
          ))}
        </View>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
  header: { gap: Spacing.xs },
  skeletons: { gap: Spacing.sm },
  fetching: { opacity: 0.6 },
  row: { gap: Spacing.sm, paddingVertical: Spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.sm },
  cell: { width: '50%', gap: Spacing.xs },
})
