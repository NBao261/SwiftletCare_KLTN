import { useCallback, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { CaretRightIcon, GraduationCapIcon, WarningCircleIcon } from 'phosphor-react-native'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BellButton } from '@/components/common/BellButton'
import { FarmExpertiseCard } from '@/components/farm/FarmExpertiseCard'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmOverviews } from '@/hooks/farm/useFarmOverviews'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { House } from '@/types'
import { countDevicesByHouse } from '@/utils/device.utils'
import { t } from '@/utils/i18n.utils'
import { countByHouseAndKind, countHousesNeedingAction, sortByPendingCount } from '@/utils/pendingWork.utils'

const STATUS_DOT_SIZE = 8
// Khung xương cao bằng một thẻ: hàng tên (26) + dòng phụ (16) + khoảng 8 + lề card 16 × 2
const CARD_SKELETON_HEIGHT = 26 + 16 + Spacing.sm + Spacing.lg * 2
const SKELETON_CARDS = 3

type ConnectionState = 'online' | 'offline' | 'none' | 'unknown'

/** Tab Trang trại của chuyên gia — danh sách nhà yến, không phải màn quản lý farm của chủ trại (không tạo farm, nhà, không ghim, không
 * thiết bị). Mỗi nhà một thẻ gọn, mọi thẻ cao bằng nhau (user, 01/12/2026): tên nhà và on/off ở góc phải cùng hàng (on khi còn ít
 * nhất một thiết bị trực tuyến), dòng "n cảnh báo · n việc chờ" · mũi tên › mở màn nhà. Nhà còn việc chờ chuyên gia đứng trước (usePendingWork);
 * số việc, tham số nằm ở màn nhà (tab "Cảnh báo & việc chờ", nút ⚙). Hồ sơ cấu hình và luật khuyến nghị (cả farm) mở từ nút trên
 * thanh tiêu đề */
export function HouseCheckBoard() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const { userId } = useFarmPrefs()
  const setCurrentFarm = useFarmPrefsStore(state => state.setCurrentFarm)
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const farmId = farm?._id ?? ''
  const housesQuery = useOrderedHouses(farmId)
  const overviewByHouse = useFarmOverviews()
  const pendingWork = usePendingWork()
  const directory = useZoneDirectory()
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const [isRefreshing, setRefreshing] = useState(false)
  const [isExpertiseOpen, setExpertiseOpen] = useState(false)

  // Chạm một dòng trong sheet "Chuyên môn" là sang màn khác: rời màn thì đóng sheet để không che màn mới
  useFocusEffect(useCallback(() => () => setExpertiseOpen(false), []))

  // Thứ tự nhà: còn việc chờ chuyên gia trước, nhiều việc trước
  const countsByHouse = countByHouseAndKind(pendingWork.items, { farmId })
  const totalByHouse = new Map(
    [...countsByHouse].map(([houseId, byKind]) => [houseId, [...byKind.values()].reduce((sum, count) => sum + count, 0)]),
  )
  const isDevicesLoaded = Boolean(sensorNodesQuery.data && cameraNodesQuery.data)
  const devicesByHouse = countDevicesByHouse(
    sensorNodesQuery.data?.data ?? [],
    cameraNodesQuery.data?.data ?? [],
    zoneId => directory.zoneById.get(zoneId)?.house_id,
  )

  // Số trên chip farm: số nhà cần xử lý của farm đó (còn cảnh báo đang mở hoặc việc chờ chuyên gia), không phải tổng việc —
  // user 01/12/2026; chip farm ở Trang chủ vẫn ghi tổng việc chờ vì Trang chủ là danh sách việc
  const pendingCountsByHouse = pendingWork.summarize().countsByHouse
  const houseIdsByFarm = new Map<string, string[]>()
  for (const house of directory.houseById.values()) {
    houseIdsByFarm.set(house.farm_id, [...(houseIdsByFarm.get(house.farm_id) ?? []), house._id])
  }
  const getHousesNeedingAction = (chipFarmId: string) =>
    countHousesNeedingAction(
      houseIdsByFarm.get(chipFarmId) ?? [],
      houseId => overviewByHouse.get(houseId)?.open_alerts ?? 0,
      pendingCountsByHouse,
    )

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const openHouse = (house: House) => router.push({ pathname: '/(tabs)/farms/[houseId]', params: { houseId: house._id } })

  // On / off của nhà: on khi còn ít nhất một thiết bị trực tuyến; chưa tải danh sách thiết bị thì chưa biết
  const getConnectionState = (houseId: string): ConnectionState => {
    if (!isDevicesLoaded) return 'unknown'
    const devices = devicesByHouse.get(houseId)
    if (!devices || devices.total === 0) return 'none'
    return devices.online > 0 ? 'online' : 'offline'
  }

  const renderHouse = (house: House) => {
    const openAlerts = overviewByHouse.get(house._id)?.open_alerts ?? 0
    const connection = getConnectionState(house._id)
    const connectionText = {
      online: t('Trực tuyến'),
      offline: t('Mất kết nối'),
      none: t('Chưa có thiết bị'),
      unknown: '_',
    }[connection]
    const taskCount = totalByHouse.get(house._id) ?? 0
    // Cảnh báo & việc chờ của nhà, cùng nội dung tab thứ hai của màn nhà: "1 cảnh báo · 7 việc chờ"
    const alertTaskText = `${t('{count} cảnh báo', { count: openAlerts })} · ${t('{count} việc chờ', { count: taskCount })}`
    const hasAlertOrTask = openAlerts > 0 || taskCount > 0

    return (
      <Card
        key={house._id}
        onPress={() => openHouse(house)}
        accessibilityLabel={`${house.name}, ${alertTaskText}, ${connectionText}`}
        accessibilityHint={t('Mở màn nhà yến')}
        style={[styles.houseCard, { borderColor: palette.border }]}
      >
        <View style={styles.texts}>
          {/* Hàng 1: tên nhà bên trái, on/off ở góc phải cùng hàng (user, 01/12/2026) */}
          <View style={styles.nameRow}>
            <Text variant="heading" numberOfLines={1} style={styles.name}>
              {house.name}
            </Text>
            {/* On / off: viên thuốc nhỏ nền Paper ở góc phải — chấm xanh khi trực tuyến, xám khi mất kết nối, không chấm khi chưa có
                thiết bị */}
            <View style={[styles.statusPill, { backgroundColor: palette.surfaceStrong }]}>
              {(connection === 'online' || connection === 'offline') && (
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: connection === 'online' ? palette.deviceOnline : palette.deviceOffline },
                  ]}
                />
              )}
              <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
                {connectionText}
              </Text>
            </View>
          </View>
          {/* Hàng 2: cảnh báo & việc chờ, cam khi còn cảnh báo hoặc việc, xám khi không */}
          <View style={styles.metaItem}>
            <WarningCircleIcon size={14} color={hasAlertOrTask ? palette.alert : palette.textSecondary} weight="bold" />
            <Text
              variant="small"
              weight="semiBold"
              color={hasAlertOrTask ? palette.alert : palette.textSecondary}
              numberOfLines={1}
              style={styles.flexText}
            >
              {alertTaskText}
            </Text>
          </View>
        </View>
        {/* Lối vào chi tiết kiểu chữ nhạt bên phải như ảnh mẫu (user, 01/12/2026): chỉ mũi tên › cỡ 24, không chữ, không nền */}
        <PressableScale
          style={styles.openLink}
          onPress={() => openHouse(house)}
          hitSlop={Spacing.md}
          accessibilityRole="button"
          accessibilityLabel={t('Xem chi tiết {name}', { name: house.name })}
        >
          <CaretRightIcon size={24} color={palette.textSecondary} weight="bold" />
        </PressableScale>
      </Card>
    )
  }

  const renderBody = () => {
    if (farmQuery.isLoading || housesQuery.isLoading) {
      return Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <Skeleton key={index} width="100%" height={CARD_SKELETON_HEIGHT} radius={Radius.lg} delayMs={index * 75} />
      ))
    }
    if (farmQuery.isError || housesQuery.isError) {
      return <EmptyState message={t('Không tải được nhà yến')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa được mời vào farm nào')} />
    if (housesQuery.houses.length === 0) return <EmptyState message={t('Chưa có nhà yến')} />
    // Nhà còn việc lên đầu, nhiều việc trước; cùng số giữ thứ tự ghim / tên như cũ
    return (
      <View style={styles.houseList}>
        {sortByPendingCount(housesQuery.houses, house => house._id, totalByHouse).map(renderHouse)}
      </View>
    )
  }

  const hasFarmChips = farmQuery.hasMultipleFarms && farm !== null
  const hasHouseCount = farm !== null && !housesQuery.isLoading && !housesQuery.isError && housesQuery.houses.length > 0

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        title={t('Nhà yến')}
        right={
          <View style={styles.headerActions}>
            {farm && (
              <IconButton
                icon={GraduationCapIcon}
                label={t('Chuyên môn của trang trại')}
                onPress={() => setExpertiseOpen(true)}
                badgeCount={pendingWork.summarize({ farmId: farm._id, isFarmLevel: true }).total}
              />
            )}
            <BellButton />
          </View>
        }
      />
      {/* Hàng chip farm và số nhà ghim dưới tiêu đề (user, 04/12/2026, như tab Nhà yến của kỹ thuật viên): chỉ các thẻ nhà cuộn */}
      {(hasFarmChips || hasHouseCount) && (
        <View style={styles.filters}>
          {hasFarmChips && (
            <ChoiceChips
              isFullBleed
              options={farmQuery.farms.map(item => ({
                id: item._id,
                label: item.name,
                count: getHousesNeedingAction(item._id),
              }))}
              selectedId={farm._id}
              onSelect={nextFarmId => {
                if (userId) setCurrentFarm(userId, nextFarmId)
              }}
              accessibilityLabel={t('Chọn trang trại')}
            />
          )}
          {/* Số nhà của farm đang xem, giữa hàng chip và các thẻ nhà, để chuyên gia biết farm có bao nhiêu nhà cần theo dõi */}
          {hasHouseCount && (
            <Text variant="body" weight="semiBold">
              {t('{count} nhà yến', { count: housesQuery.houses.length })}
            </Text>
          )}
        </View>
      )}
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
      {/* Hồ sơ cấu hình, luật khuyến nghị thuộc cả farm: mở từ nút trên thanh tiêu đề (user, 01/12/2026), tiêu đề lớn */}
      {farm && (
        <BottomSheet visible={isExpertiseOpen} onClose={() => setExpertiseOpen(false)}>
          <Text variant="title">{t('Chuyên môn của trang trại')}</Text>
          <FarmExpertiseCard farmId={farm._id} hidesTitle />
        </BottomSheet>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  // Hàng lọc ghim dưới tiêu đề: cùng lề ngang với danh sách để chip tràn mép (isFullBleed) đúng như trước
  filters: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.sm, gap: Spacing.md },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  // Thẻ trắng một hàng, viền mảnh để tách khỏi nền Paper (user, 01/12/2026)
  houseCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: BorderWidth.regular },
  houseList: { gap: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.sm },
  // Tên co lại, cắt "…" khi dài; on/off giữ nguyên bề ngang ở góc phải
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  // flex 1: tên chiếm phần còn lại nên on/off luôn nằm sát góc phải
  name: { flex: 1, minWidth: 0 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  // Mỗi dòng phụ một hàng: icon / chấm + chữ, chữ dài thì cắt "…"
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  flexText: { flexShrink: 1 },
  dot: { width: STATUS_DOT_SIZE, height: STATUS_DOT_SIZE, borderRadius: Radius.full },
  openLink: { alignItems: 'center', justifyContent: 'center' },
})
