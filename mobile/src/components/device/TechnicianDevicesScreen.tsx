import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { DeviceList } from '@/components/device/DeviceList'
import { RemovedDevicesList } from '@/components/device/RemovedDevicesList'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { TechnicianDeviceDetailSheet } from '@/components/farm/TechnicianDeviceDetailSheet'
import { TechnicianHouseFilterBar } from '@/components/farm/TechnicianHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { refetchVisibleQueries } from '@/config/queryClient'
import { Radius, Spacing } from '@/constants/theme'
import { useDeviceInventory } from '@/hooks/device/useDeviceInventory'
import { useOpenedDevice } from '@/hooks/device/useOpenedDevice'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { countAttention, parseDeviceTab, type DeviceTab } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'
import { RETURN_TO_DEVICES } from '@/utils/navigation.utils'
import { canPerform } from '@/utils/permission.utils'

// Giờ "tín hiệu … trước" và thiết bị chờ quá 15 phút được tính lại mỗi phút
const NOW_REFRESH_MS = 60 * 1000
const SCOPE_SKELETON_HEIGHT = 160

/** Thiết bị của kỹ thuật viên (FARM-FR-005, 006, 008, 013, 015; G-36), như trang Thiết bị web của kỹ thuật viên: chỉ các nhà được
 * giao, hàng lọc Nhà ▾ (thợ nghĩ theo nhà, không có ô Trang trại), bốn tab với "Cần xử lý" mở sẵn khi có thiết bị cần xử lý; chạm
 * một hàng mở sheet của kỹ thuật viên (khởi động lại, cập nhật lại firmware, cài lại Wi-Fi, bộ phận, cảnh báo và phiếu đang mở).
 * Nút "Thêm thiết bị" và nút trong sheet mở Cài đặt của nhà, nơi thêm, dời, thay, gỡ (SF-01); ‹ ở đó về lại trang này.
 * Dưới cùng là thiết bị gỡ trong 24 giờ kèm nút khôi phục (FARM-FR-008). Tham số: houseId, tab, deviceId như màn của chủ trại */
export function TechnicianDevicesScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const returnBack = useReturnBack()
  const toast = useToastMessage()
  const user = useAuthStore(state => state.user)
  const canRestore = canPerform(user, 'setupDevice')
  const params = useLocalSearchParams<{ houseId?: string; tab?: string; deviceId?: string }>()
  const now = useNow(NOW_REFRESH_MS)
  // Nhà đang lọc; null là mọi nhà được giao. Link tới một thiết bị thì xem mọi nhà cho thấy thiết bị đó
  const [houseId, setHouseId] = useState<string | null>(params.deviceId ? null : params.houseId || null)
  // Tab chọn tay hay theo link; null là chưa chọn, chọn một lần khi danh sách và cảnh báo đã tải xong
  const [pickedTab, setPickedTab] = useState<DeviceTab | null>(() => (params.deviceId ? 'all' : parseDeviceTab(params.tab)))
  const [isHousePickerOpen, setHousePickerOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const farms = useFarms().data?.data ?? []
  const housesQuery = useAllHouses()
  const farmNameById = new Map(farms.map(farm => [farm._id, farm.name]))
  const house = housesQuery.houses.find(item => item._id === houseId) ?? null
  // Được giao nhà ở từ 2 farm thì ghi thêm tên farm, vì hai farm có thể có nhà trùng tên
  const scopeHouses = (house ? [house] : housesQuery.houses).map(item => ({
    _id: item._id,
    name: farms.length > 1 ? `${farmNameById.get(item.farm_id) ?? '_'} · ${item.name}` : item.name,
  }))
  const inventory = useDeviceInventory(scopeHouses, canRestore)
  const isListLoading = housesQuery.isLoading || inventory.isLoading
  const isListSettled = !isListLoading && !inventory.isAlertsLoading
  // Tải lỗi thì danh sách chưa đủ để kết luận thiết bị của link đã bị gỡ
  const isLinkCheckable = isListSettled && !housesQuery.isError && !inventory.isError
  const openedDevice = useOpenedDevice(inventory.items, isLinkCheckable, toast.show)
  // Như web: vào "Cần xử lý" khi có thiết bị cần xử lý, không thì "Tất cả"; chốt lại để lượt tải sau không tự nhảy tab
  if (pickedTab === null && isListSettled) setPickedTab(countAttention(inventory.items, now) > 0 ? 'attention' : 'all')

  // Cài đặt của nhà nằm trong tab, trang này ở stack gốc: returnTo để ‹ về lại đây
  const openHouseSettings = (targetHouseId: string, zoneId = '') =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: targetHouseId, zoneId, returnTo: RETURN_TO_DEVICES },
    })
  // Thêm thiết bị: đang lọc một nhà hay chỉ được giao một nhà thì vào thẳng, không thì chọn nhà trước
  const addDevice = () => {
    if (scopeHouses.length === 1) openHouseSettings(scopeHouses[0]._id)
    else setHousePickerOpen(true)
  }
  const openedItem = openedDevice.openedItem

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (housesQuery.isLoading) return <Skeleton width="100%" height={SCOPE_SKELETON_HEIGHT} radius={Radius.lg} />
    if (housesQuery.isError && housesQuery.houses.length === 0) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (housesQuery.houses.length === 0) return <EmptyState message={t('Bạn chưa được giao nhà nào')} />
    return (
      <>
        <TechnicianHouseFilterBar houseId={house?._id ?? null} onSelectHouse={setHouseId} />
        <DeviceList
          items={inventory.items}
          tab={pickedTab ?? 'all'}
          onSelectTab={setPickedTab}
          now={now}
          // Chưa chọn tab mặc định thì chờ, kẻo thấy "Tất cả" rồi bị chuyển sang "Cần xử lý"
          isLoading={isListLoading || pickedTab === null}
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
        {canRestore && (
          <>
            <Button label={t('Thêm thiết bị')} variant="outline" onPress={addDevice} />
            <Text variant="small" color={palette.textSecondary}>
              {t('Thêm thiết bị ở Cài đặt của nhà. Muốn dời, thay hay gỡ thì chạm vào thiết bị.')}
            </Text>
          </>
        )}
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
      <TechnicianDeviceDetailSheet
        selected={openedItem?.entry ?? null}
        onClose={openedDevice.close}
        houseName={openedItem?.houseName}
        onManage={
          openedItem && canRestore
            ? () =>
                openHouseSettings(
                  openedItem.houseId,
                  openedItem.entry.kind === 'controller' ? openedItem.entry.device.zone_id : '',
                )
            : undefined
        }
      />
      <OptionSheet
        visible={isHousePickerOpen}
        title={t('Chọn nhà yến')}
        options={scopeHouses.map(item => ({ id: item._id, label: item.name }))}
        onSelect={id => {
          setHousePickerOpen(false)
          openHouseSettings(id)
        }}
        onClose={() => setHousePickerOpen(false)}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
