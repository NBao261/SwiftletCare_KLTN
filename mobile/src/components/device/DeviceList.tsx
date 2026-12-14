import { StyleSheet, View } from 'react-native'
import { RetryLine } from '@/components/common/RetryLine'
import { DeviceRow } from '@/components/device/DeviceRow'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { countAttention, DEVICE_TABS, filterDevicesByTab, type DeviceListItem, type DeviceTab } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_ROWS = 3
const ROW_SKELETON_HEIGHT = 64

// Tên tab, cùng web (devices.i18n tab.*)
const TAB_LABELS: Record<DeviceTab, string> = {
  all: 'Tất cả',
  attention: 'Cần xử lý',
  ONLINE: 'Đang hoạt động',
  PENDING: 'Chờ kết nối',
}

// Câu khi tab không có thiết bị nào
const EMPTY_TEXTS: Record<DeviceTab, string> = {
  all: 'Chưa có thiết bị nào',
  attention: 'Không có thiết bị nào cần xử lý',
  ONLINE: 'Không có thiết bị nào đang hoạt động',
  PENDING: 'Không có thiết bị nào chờ kết nối',
}

interface DeviceListProps {
  items: DeviceListItem[]
  tab: DeviceTab
  onSelectTab: (tab: DeviceTab) => void
  now: number
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  // Cảnh báo không tải được: tab "Cần xử lý" chỉ còn tính theo trạng thái thiết bị, báo một dòng kèm thử lại như web
  isAlertsError: boolean
  onRetryAlerts: () => void
  onOpenDevice: (item: DeviceListItem) => void
}

// Danh sách của màn Thiết bị, dùng chung các role: bốn tab Tất cả · Cần xử lý (n) · Đang hoạt động · Chờ kết nối như web, rồi các
// hàng thiết bị trong một card trắng. Tab "Cần xử lý": mất kết nối, chờ quá 15 phút, camera lỗi, cập nhật firmware không lên hoặc
// còn cảnh báo thiết bị đang mở, mất kết nối lâu nhất lên đầu (FARM-FR-015, `utils/deviceWork.utils`)
export function DeviceList({
  items,
  tab,
  onSelectTab,
  now,
  isLoading,
  isError,
  onRetry,
  isAlertsError,
  onRetryAlerts,
  onOpenDevice,
}: DeviceListProps) {
  const palette = usePalette()
  const attentionCount = countAttention(items, now)
  const visibleItems = filterDevicesByTab(items, tab, now)

  const renderRows = () => {
    if (isLoading) {
      return (
        <View style={styles.skeletons}>
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <Skeleton
              key={index}
              width="100%"
              height={ROW_SKELETON_HEIGHT}
              radius={Radius.md}
              color={palette.surfaceStrong}
              delayMs={index * 75}
            />
          ))}
        </View>
      )
    }
    if (isError && items.length === 0) {
      return <EmptyState message={t('Không tải được danh sách thiết bị')} actionLabel={t('Thử lại')} onAction={onRetry} />
    }
    if (visibleItems.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary} style={styles.empty}>
          {t(EMPTY_TEXTS[tab])}
        </Text>
      )
    }
    return visibleItems.map((item, index) => (
      <DeviceRow
        key={item.entry.device._id}
        item={item}
        now={now}
        hasDivider={index < visibleItems.length - 1}
        onPress={() => onOpenDevice(item)}
      />
    ))
  }

  return (
    <View style={styles.block}>
      <UnderlineTabs
        isScrollable
        options={DEVICE_TABS.map(id => ({
          id,
          label: t(TAB_LABELS[id]),
          count: id === 'attention' && !isLoading ? attentionCount : undefined,
        }))}
        selectedId={tab}
        onSelect={onSelectTab}
        accessibilityLabel={t('Lọc thiết bị theo tình trạng')}
      />
      {isAlertsError && (
        <RetryLine
          message={t('Chưa tải được cảnh báo của thiết bị, nên tab Cần xử lý có thể thiếu thiết bị')}
          onRetry={onRetryAlerts}
        />
      )}
      <Card>{renderRows()}</Card>
    </View>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.md },
  skeletons: { gap: Spacing.sm },
  empty: { paddingVertical: Spacing.md },
})
