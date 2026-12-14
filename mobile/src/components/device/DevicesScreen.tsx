import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { DeviceList } from '@/components/device/DeviceList'
import { RemovedDevicesList } from '@/components/device/RemovedDevicesList'
import { DeviceDetailSheet } from '@/components/farm/DeviceDetailSheet'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { refetchVisibleQueries } from '@/config/queryClient'
import { Radius, Spacing } from '@/constants/theme'
import { useFarmDeviceScope } from '@/hooks/device/useFarmDeviceScope'
import { useOpenedDevice } from '@/hooks/device/useOpenedDevice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { parseDeviceTab, type DeviceTab } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

// Giờ "tín hiệu … trước" và thiết bị chờ quá 15 phút được tính lại mỗi phút
const NOW_REFRESH_MS = 60 * 1000
const SCOPE_SKELETON_HEIGHT = 160

/** Thiết bị của chủ trại (FARM-FR-005, 006, 008, 015; G-36), như trang Thiết bị của web: hàng lọc Trang trại ▾ · Nhà ▾ · Khu vực ▾,
 * bốn tab Tất cả · Cần xử lý (n) · Đang hoạt động · Chờ kết nối, mỗi thiết bị một hàng với nhà · tầng, tín hiệu gần nhất và việc cần
 * làm; chạm mở sheet chi tiết (chẩn đoán, khởi động lại, Wi-Fi, bộ phận, cảnh báo và phiếu đang mở). Dưới cùng là thiết bị gỡ trong
 * 24 giờ kèm nút khôi phục. Tham số: houseId (lọc sẵn nhà), tab, deviceId (mở sẵn sheet của thiết bị đó) */
export function DevicesScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const returnBack = useReturnBack()
  const toast = useToastMessage()
  const user = useAuthStore(state => state.user)
  const canRestore = canPerform(user, 'setupDevice')
  const params = useLocalSearchParams<{ tab?: string; deviceId?: string }>()
  const now = useNow(NOW_REFRESH_MS)
  // Link tới một thiết bị thì ở tab Tất cả, để hàng của nó có trong danh sách sau sheet
  const [tab, setTab] = useState<DeviceTab>(() => (params.deviceId ? 'all' : (parseDeviceTab(params.tab) ?? 'all')))
  const [isRefreshing, setRefreshing] = useState(false)
  const scope = useFarmDeviceScope(canRestore)
  const { farmQuery, inventory } = scope
  const openedDevice = useOpenedDevice(inventory.items, scope.isListSettled, toast.show)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={SCOPE_SKELETON_HEIGHT} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (farmQuery.farms.length === 0) return <EmptyState message={t('Bạn chưa có trang trại nào')} />
    return (
      <>
        <FarmHouseFilterBar {...scope.filterBarProps} />
        <DeviceList
          items={scope.items}
          tab={tab}
          onSelectTab={setTab}
          now={now}
          isLoading={scope.isListLoading}
          isError={inventory.isError}
          onRetry={inventory.refetch}
          isAlertsError={inventory.isAlertsError}
          onRetryAlerts={inventory.refetchAlerts}
          onOpenDevice={openedDevice.open}
        />
        {canRestore && (
          <RemovedDevicesList
            items={inventory.removedItems}
            isError={inventory.isRemovedError}
            onRetry={inventory.refetchRemoved}
            onRestored={toast.show}
          />
        )}
        <Text variant="small" color={palette.textSecondary}>
          {t('Thêm, dời, thay hay gỡ thiết bị ở Cài đặt của từng nhà.')}
        </Text>
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Thiết bị')} onBack={returnBack ?? goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
      <DeviceDetailSheet
        selected={openedDevice.openedItem?.entry ?? null}
        onClose={openedDevice.close}
        houseName={openedDevice.openedItem?.houseName}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
