import { StyleSheet, View } from 'react-native'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ComparisonSortKey, HouseComparisonRow, SiteCause } from '@/types'
import { COMPARISON_METRICS, formatComparisonValue, isComparisonWarning } from '@/utils/houseComparison.utils'
import { getSiteCauseLabel } from '@/utils/label.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

interface HouseComparisonCardProps {
  row: HouseComparisonRow
  sort: ComparisonSortKey
  onPress: () => void
}

// Một nhà trong So sánh nhà: tên, lưới 2 cột chín chỉ số theo nhóm của bảng web, nguyên nhân tại chỗ. Không có điểm tổng
// hay xếp hạng; chỉ số đang dùng để sắp được in đậm. Chạm thẻ mở nhà đó ở tab Môi trường
export function HouseComparisonCard({ row, sort, onPress }: HouseComparisonCardProps) {
  const palette = usePalette()
  const causes = (Object.entries(row.site_causes ?? {}) as [SiteCause, number][]).filter(([, count]) => count > 0)

  return (
    <Card
      onPress={onPress}
      style={styles.card}
      accessibilityLabel={row.name}
      accessibilityHint={t('Mở nhà này ở tab Môi trường')}
    >
      <View style={styles.header}>
        <Text variant="body" weight="semiBold" style={styles.name} numberOfLines={1}>
          {row.name}
        </Text>
        <SimulatedBadge simulated={row.simulated} />
        <Text variant="small" color={palette.textSecondary}>
          {t('Xem nhà này ›')}
        </Text>
      </View>
      <View style={styles.grid}>
        {COMPARISON_METRICS.map(metric => {
          const value = row[metric.key]
          const isSorted = sort === metric.key
          const isWarning = isComparisonWarning(metric.key, value)
          return (
            <View key={metric.key} style={styles.cell}>
              <Text variant="small" color={isSorted ? palette.text : palette.textSecondary} weight={isSorted ? 'semiBold' : undefined}>
                {t(metric.label)}
              </Text>
              <Text
                variant="body"
                weight={isSorted || isWarning ? 'bold' : undefined}
                color={value === null ? palette.textSecondary : isWarning ? palette.alert : palette.text}
              >
                {formatComparisonValue(metric.key, value)}
              </Text>
            </View>
          )
        })}
      </View>
      {causes.length > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Nguyên nhân tại chỗ: {causes}', {
            causes: causes.map(([cause, count]) => `${getSiteCauseLabel(cause)} · ${formatDecimal(count, 0)}`).join(', '),
          })}
        </Text>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  name: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.md },
  cell: { width: '50%', gap: Spacing.xs, paddingRight: Spacing.sm },
})
