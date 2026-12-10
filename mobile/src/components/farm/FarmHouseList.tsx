import { useRef, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'phosphor-react-native'
import { refetchVisibleQueries } from '@/config/queryClient'
import { BellButton } from '@/components/common/BellButton'
import { HOUSE_CARD_HEIGHT, HouseCard } from '@/components/farm/HouseCard'
import { CreateItemSheet } from '@/components/farm/settings/CreateItemSheet'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useOpenAlertCountsOfHouses } from '@/hooks/alert/useOpenAlertCountsOfHouses'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useCreateHouse } from '@/hooks/farm/useCreateHouse'
import { useFarms } from '@/hooks/farm/useFarms'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { usePinnedHouseIds } from '@/hooks/farm/usePinnedHouseIds'
import { useToggleHousePin } from '@/hooks/farm/useToggleHousePin'
import { useZonesOfHouses } from '@/hooks/farm/useZonesOfHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { HOUSE_FLOOR_RULE } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_CARD_COUNT = 2

/** Nhà yến của một trang trại (user, 05/12/2026): bấm thẻ farm ở tab Trang trại mở màn này, mỗi nhà một thẻ (HouseCard) — bấm thẻ mở
 * màn nhà, nút ghim đưa nhà lên đầu danh sách (chung web), bánh răng mở Thông tin nhà. Nút + ở tiêu đề thêm nhà yến (FARM-FR-002), nhà đã ghim lên đầu như web. Màn của chủ trại */
export function FarmHouseList() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const { farmId = '' } = useLocalSearchParams<{ farmId?: string }>()
  const user = useAuthStore(state => state.user)
  const farmsQuery = useFarms()
  const farm = (farmsQuery.data?.data ?? []).find(item => item._id === farmId) ?? null
  const housesQuery = useOrderedHouses(farmId)
  const houses = housesQuery.houses
  const houseIds = houses.map(house => house._id)
  const zonesQuery = useZonesOfHouses(houseIds)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const alertCounts = useOpenAlertCountsOfHouses(houseIds)
  const createHouse = useCreateHouse()
  // Nhà vừa tạo: mở tiếp trang Thông tin nhà để thêm khu vực cho từng tầng (backend không tự tạo khu vực theo số tầng)
  const createdHouseId = useRef<string | null>(null)
  const toast = useToastMessage()
  const [isRefreshing, setRefreshing] = useState(false)
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  // Mỗi lần mở sheet một key mới để sheet bắt đầu trống
  const [sheetKey, setSheetKey] = useState(0)
  const canCreateHouse = canPerform(user, 'createHouse')
  const canOpenHouseInfo = canPerform(user, 'editHouse')
  const canPinHouse = canPerform(user, 'pinHouse')
  // Nhà đã ghim (lưu ở backend, chung web): thẻ hiện icon ghim đặc, danh sách đã đưa nhà ghim lên đầu (useOrderedHouses)
  const pinnedHouseIds = new Set(usePinnedHouseIds())
  const togglePin = useToggleHousePin()

  // Số khu vực và thiết bị theo nhà: controller thuộc zone, zone thuộc nhà; camera gắn thẳng nhà
  const houseIdByZoneId = new Map(zonesQuery.zones.map(zone => [zone._id, zone.house_id]))
  const zoneCountByHouse = new Map<string, number>()
  for (const zone of zonesQuery.zones) zoneCountByHouse.set(zone.house_id, (zoneCountByHouse.get(zone.house_id) ?? 0) + 1)
  const devicesByHouse = new Map<string, { online: number; total: number }>()
  const countDevice = (houseId: string | undefined, isOnline: boolean) => {
    if (!houseId) return
    const devices = devicesByHouse.get(houseId) ?? { online: 0, total: 0 }
    devicesByHouse.set(houseId, { online: devices.online + (isOnline ? 1 : 0), total: devices.total + 1 })
  }
  for (const node of sensorNodesQuery.data?.data ?? []) countDevice(houseIdByZoneId.get(node.zone_id), node.status === 'ONLINE')
  for (const camera of cameraNodesQuery.data?.data ?? []) countDevice(camera.house_id, camera.status === 'ONLINE')
  const isDeviceCountMissing = zonesQuery.isLoading || sensorNodesQuery.isLoading || cameraNodesQuery.isLoading

  const openHouse = (houseId: string) => router.push({ pathname: '/(tabs)/farms/[houseId]', params: { houseId } })
  // Bánh răng của thẻ nhà: trang Thông tin nhà (nhà, khu vực, vị trí); cài đặt của nhà ở ⚙ trong màn nhà (user, 05/12/2026)
  const openHouseInfo = (houseId: string) => router.push({ pathname: '/(tabs)/farms/[houseId]/info', params: { houseId } })
  // Ghim / bỏ ghim đổi ngay trên màn; lỗi thì trả lại như cũ và báo
  const toggleHousePin = (houseId: string) => {
    const isPinned = pinnedHouseIds.has(houseId)
    togglePin.mutate(
      { houseId, isPinned },
      { onError: () => toast.show(isPinned ? t('Không bỏ ghim được nhà') : t('Không ghim được nhà')) },
    )
  }
  const openHouseSheet = () => {
    setSheetKey(key => key + 1)
    setHouseSheetOpen(true)
  }

  // Kéo xuống: tải lại mọi khối đang hiện
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (farmsQuery.isLoading || housesQuery.isLoading) {
      return Array.from({ length: SKELETON_CARD_COUNT }, (_, index) => (
        <Skeleton key={index} width="100%" height={HOUSE_CARD_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (farmsQuery.isError || housesQuery.isError) {
      return <EmptyState message={t('Không tải được nhà yến')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (!farm) return <EmptyState message={t('Không tìm thấy trang trại')} />
    if (houses.length === 0) {
      return (
        <EmptyState
          message={t('Farm chưa có nhà yến')}
          actionLabel={canCreateHouse ? t('Thêm nhà yến') : undefined}
          onAction={canCreateHouse ? openHouseSheet : undefined}
        />
      )
    }
    return houses.map(house => (
      <HouseCard
        key={house._id}
        house={house}
        zoneCount={zonesQuery.isLoading ? undefined : (zoneCountByHouse.get(house._id) ?? 0)}
        devices={isDeviceCountMissing ? undefined : (devicesByHouse.get(house._id) ?? { online: 0, total: 0 })}
        openAlertCount={alertCounts.countByHouse.get(house._id)}
        onOpen={() => openHouse(house._id)}
        onOpenInfo={canOpenHouseInfo ? () => openHouseInfo(house._id) : undefined}
        isPinned={pinnedHouseIds.has(house._id)}
        onTogglePin={canPinHouse ? () => toggleHousePin(house._id) : undefined}
      />
    ))
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          isTinted
          title={farm?.name ?? t('Nhà yến')}
          onBack={() => router.back()}
          right={
            <View style={styles.headerActions}>
              {canCreateHouse && farm && houses.length > 0 && (
                <IconButton icon={PlusIcon} label={t('Thêm nhà yến')} onPress={openHouseSheet} />
              )}
              <BellButton />
            </View>
          }
        />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }]}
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
        {farm && (
          <CreateItemSheet
            key={sheetKey}
            visible={isHouseSheetOpen}
            title={t('Thêm nhà yến')}
            scopeLabel={farm.name}
            nameLabel={t('Tên nhà')}
            numberLabel={t('Số tầng')}
            numberRule={HOUSE_FLOOR_RULE}
            existingNames={houses.map(item => item.name)}
            duplicateMessage={t('Farm đã có nhà tên này')}
            // Như web: số tầng để trống thì backend lấy 1, mô tả tuỳ chọn
            isNumberOptional
            descriptionLabel={t('Mô tả (tuỳ chọn)')}
            submit={async (name, floors, description) => {
              const created = await createHouse.mutateAsync({
                farmId: farm._id,
                payload: { name, ...(floors !== undefined ? { floors } : {}), ...(description ? { description } : {}) },
              })
              createdHouseId.current = created._id
            }}
            onCreated={() => {
              setHouseSheetOpen(false)
              const houseId = createdHouseId.current
              if (!houseId) {
                toast.show(t('Đã thêm nhà yến'))
                return
              }
              router.push({ pathname: '/(tabs)/farms/[houseId]/info', params: { houseId, isNew: '1' } })
            }}
            onClose={() => setHouseSheetOpen(false)}
          />
        )}
      </View>
      {/* Toast nằm ngoài phần dựng lại theo ngôn ngữ để không mất khi đổi ngôn ngữ */}
      {toast.message && <Toast message={toast.message} bottomOffset={TAB_BAR_OVERLAP + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.lg },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
})
