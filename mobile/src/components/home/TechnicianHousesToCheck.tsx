import { Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { selectTechnicianHouses, type TechnicianHouseRow } from '@/utils/technicianHouse.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'

// Trang chủ chỉ nêu vài nhà gấp nhất; đủ danh sách ở tab Nhà được giao
const MAX_HOUSES = 3
const ROW_HEIGHT = 56

interface TechnicianHousesToCheckProps {
  rows: readonly TechnicianHouseRow[]
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

// Câu tình trạng ngắn của một nhà: số cảnh báo, số thiết bị mất kết nối
function describeIssues(row: TechnicianHouseRow): string {
  return [
    (row.openAlertCount ?? 0) > 0 ? t('{count} cảnh báo', { count: row.openAlertCount ?? 0 }) : null,
    row.devices.offline > 0 ? t('{count} mất kết nối', { count: row.devices.offline }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "Nhà cần xử lý" ở Trang chủ của kỹ thuật viên: tối đa 3 nhà có cảnh báo đang mở hoặc thiết bị mất kết nối, nhiều cảnh báo
 * trước; chạm mở màn nhà. Không nhà nào cần xử lý thì một dòng "Mọi nhà đều bình thường" */
export function TechnicianHousesToCheck({ rows, isLoading, isError, onRetry }: TechnicianHousesToCheckProps) {
  const palette = usePalette()

  if (isLoading) return <Skeleton width="100%" height={ROW_HEIGHT * 2} />
  if (isError) {
    return <EmptyState message={t('Không tải được tình trạng nhà')} actionLabel={t('Thử lại')} onAction={onRetry} />
  }
  const houses = selectTechnicianHouses(rows, 'attention', '').slice(0, MAX_HOUSES)
  if (houses.length === 0) {
    return (
      <Card>
        <Text variant="small" color={palette.textSecondary}>
          {rows.length === 0 ? t('Bạn chưa được giao nhà nào') : t('Mọi nhà đều bình thường')}
        </Text>
      </Card>
    )
  }

  return (
    <Card style={styles.card}>
      {houses.map((row, index) => {
        const issues = describeIssues(row)
        return (
          <Pressable
            key={row.house._id}
            // Lối tắt từ Trang chủ: ‹ ở màn nhà về Trang chủ, không về danh sách Nhà yến (như thẻ Zone của chủ trại)
            onPress={() =>
              router.navigate({
                pathname: '/(tabs)/farms/[houseId]',
                params: { houseId: row.house._id, returnTo: RETURN_TO_HOME },
              })
            }
            style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
            accessibilityRole="button"
            accessibilityLabel={`${row.house.name}, ${issues}`}
            accessibilityHint={t('Mở màn nhà yến')}
          >
            <View style={styles.texts}>
              <Text variant="body" weight="semiBold" numberOfLines={1}>
                {row.house.name}
              </Text>
              <Text variant="small" weight="semiBold" color={palette.alert} numberOfLines={1}>
                {issues}
              </Text>
            </View>
            <CaretRightIcon size={16} color={palette.textSecondary} />
          </Pressable>
        )
      })}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { paddingVertical: Spacing.xs, gap: 0 },
  row: { minHeight: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm },
  texts: { flex: 1, gap: Spacing.xs },
})
