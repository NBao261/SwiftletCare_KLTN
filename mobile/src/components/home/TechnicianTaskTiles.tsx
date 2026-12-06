import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { BellIcon, CalendarCheckIcon, ClipboardTextIcon, WrenchIcon, type Icon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useAlertBadgeCount } from '@/hooks/alert/useAlertBadgeCount'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { usePalette } from '@/hooks/theme/usePalette'
import { useOpenWorkOrderCount } from '@/hooks/work-order/useOpenWorkOrderCount'
import { t } from '@/utils/i18n.utils'

// Lề 16×2 + số 34 + khoảng 8 + tên việc 2 dòng 22×2
const TILE_HEIGHT = 118

interface TaskTileProps {
  icon: Icon
  label: string
  // undefined khi đang tải, null khi lỗi (hiện "_")
  count: number | null | undefined
  onPress: () => void
}

// Một ô việc: số > 0 là việc đang chờ bạn (cam), 0 xám; chạm mở thẳng chỗ làm việc đó
function TaskTile({ icon: IconComponent, label, count, onPress }: TaskTileProps) {
  const palette = usePalette()
  if (count === undefined) {
    return (
      <View style={styles.slot}>
        <Skeleton width="100%" height={TILE_HEIGHT} />
      </View>
    )
  }
  const hasWork = (count ?? 0) > 0
  const value = count === null ? '_' : String(count)
  return (
    // Bố cục như ô việc Trang chủ chủ trại (user, 05/12/2026): số lớn trên trái, icon xám góc phải, tên việc đậm bên dưới
    <Card style={styles.tile} onPress={onPress} accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.topRow}>
        <Text variant="title" weight="semiBold" color={hasWork ? palette.alert : palette.text}>
          {value}
        </Text>
        <IconComponent size={20} color={palette.textSecondary} />
      </View>
      <Text variant="body" weight="semiBold" numberOfLines={2}>
        {label}
      </Text>
    </Card>
  )
}

// Đọc số từ query: đang tải → undefined, lỗi → null
function toCount(query: { data?: number; isLoading: boolean; isError: boolean }): number | null | undefined {
  if (query.isLoading) return undefined
  if (query.isError || query.data === undefined) return null
  return query.data
}

/** "Việc cần làm" ở Trang chủ của kỹ thuật viên: 4 ô 2×2 — cảnh báo chờ xác nhận (tab Cảnh báo), phiếu giao cho tôi và bảo trì
 * đến hạn (tab Công việc), ngày chờ đánh giá (BR-31, màn Đánh giá ngày). Mở app là biết hôm nay phải làm gì */
export function TechnicianTaskTiles() {
  const alertQuery = useAlertBadgeCount()
  const workOrderQuery = useOpenWorkOrderCount(true, true)
  const dueQuery = useDueMaintenance()
  const pendingDays = usePendingHealthDays()

  return (
    <View style={styles.grid}>
      <View style={styles.row}>
        <TaskTile
          icon={BellIcon}
          label={t('Cảnh báo chờ xác nhận')}
          count={toCount(alertQuery)}
          onPress={() => router.navigate('/(tabs)/alerts')}
        />
        <TaskTile
          icon={ClipboardTextIcon}
          label={t('Phiếu giao cho tôi')}
          count={toCount(workOrderQuery)}
          onPress={() => router.navigate({ pathname: '/(tabs)/work', params: { tab: 'orders' } })}
        />
      </View>
      <View style={styles.row}>
        <TaskTile
          icon={WrenchIcon}
          label={t('Bảo trì đến hạn')}
          count={toCount({ ...dueQuery, data: dueQuery.data?.length })}
          onPress={() => router.navigate({ pathname: '/(tabs)/work', params: { tab: 'maintenance' } })}
        />
        <TaskTile
          icon={CalendarCheckIcon}
          label={t('Ngày chờ đánh giá')}
          count={toCount({ ...pendingDays, data: pendingDays.data.length })}
          onPress={() => router.push('/pending-tasks')}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { gap: Spacing.sm },
  row: { flexDirection: 'row', gap: Spacing.sm },
  slot: { flex: 1 },
  tile: { flex: 1, minHeight: TILE_HEIGHT, gap: Spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
})
