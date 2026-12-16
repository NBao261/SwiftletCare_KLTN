import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { DeviceList } from '@/components/device/DeviceList'
import { DeviceDetailSheet } from '@/components/farm/DeviceDetailSheet'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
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
import { parseDeviceTab, type DeviceTab } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'

// Giờ "tín hiệu … trước" và thiết bị chờ quá 15 phút được tính lại mỗi phút
const NOW_REFRESH_MS = 60 * 1000
const SCOPE_SKELETON_HEIGHT = 160

/** Thiết bị của chuyên gia, chỉ xem (Report 3 §2.4; FARM-FR-005, 015), như trang Thiết bị web mở cho chuyên gia: hàng lọc Trang trại ▾ ·
 * Nhà ▾ · Khu vực ▾, bốn tab Tất cả · Cần xử lý (n) · Đang hoạt động · Chờ kết nối, chạm một hàng mở sheet chẩn đoán với bộ phận và
 * việc đang mở của thiết bị; không có thiết lập, khôi phục hay lệnh tới thiết bị. Tham số: houseId, tab, deviceId như màn của chủ trại */
export function ExpertDevicesScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const returnBack = useReturnBack()
  const toast = useToastMessage()
  const params = useLocalSearchParams<{ tab?: string; deviceId?: string }>()
  const now = useNow(NOW_REFRESH_MS)
  // Link tới một thiết bị thì ở tab Tất cả, để hàng của nó có trong danh sách sau sheet
  const [tab, setTab] = useState<DeviceTab>(() => (params.deviceId ? 'all' : (parseDeviceTab(params.tab) ?? 'all')))
  const [isRefreshing, setRefreshing] = useState(false)
  const scope = useFarmDeviceScope(false)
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
    if (farmQuery.farms.length === 0) return <EmptyState message={t('Bạn chưa thuộc trang trại nào. Hãy nhờ chủ trại mời bạn')} />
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
        showsRegisteredDate
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
