import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { BasketIcon, ChartLineIcon, GearSixIcon, HeartbeatIcon, LightbulbIcon } from 'phosphor-react-native'
import { BellButton } from '@/components/common/BellButton'
import { ActuatorSection } from '@/components/farm/ActuatorSection'
import { BirdCountStrip } from '@/components/farm/BirdCountStrip'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { HouseCameraPanel } from '@/components/farm/HouseCameraPanel'
import { HouseZoneFilterBar } from '@/components/farm/HouseZoneFilterBar'
import { LiveSensorPanel } from '@/components/farm/LiveSensorPanel'
import { RelayControlSheet } from '@/components/farm/RelayControlSheet'
import { TechnicianHouseWork } from '@/components/farm/TechnicianHouseWork'
import { ZoneAlertRow } from '@/components/farm/ZoneAlertRow'
import { HomeSection } from '@/components/home/HomeSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { ProfileShortcutCard } from '@/components/profile/ProfileShortcutCard'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseDetail } from '@/hooks/farm/useHouseDetail'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { RelayName } from '@/types'
import { t } from '@/utils/i18n.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'

// Cao bằng lưới cảm biến 2 cột × 3 hàng (mỗi ô khoảng 82, 2 khoảng 8)
const SENSOR_SKELETON_HEIGHT = 262

interface RelaySelection {
  controllerId: string
  relay: RelayName
}

/** Màn nhà của kỹ thuật viên (mở từ Nhà được giao, Trang chủ, cảnh báo): đầu màn là việc ở nhà này — ca của tôi, cảnh báo đang
 * mở, thiết bị mất kết nối, phiếu đang mở (AUTH-FR-014, OPS-FR-002); rồi camera, đàn chim hôm nay, cảm biến và relay của tầng đang
 * chọn để điều khiển tay tại chỗ (ENV-FR-016/018); cuối màn là lối tắt ghi thu hoạch, chấm ngày, khuyến nghị của nhà. Hàng lọc
 * chọn trong mọi nhà được giao (không theo farm). ⚙ mở Thiết bị và tham số. Màn riêng của kỹ thuật viên, dùng chung các khối
 * của màn nhà */
export function HouseTechnicianView() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const { houseId, zoneId: requestedZoneId } = useLocalSearchParams<{ houseId: string; zoneId?: string }>()
  const { userId } = useFarmPrefs()
  const setLastZone = useFarmPrefsStore(state => state.setLastZone)
  const [selectedZoneId, setSelectedZoneId] = useState<string | undefined>(requestedZoneId)
  // Mở lại cùng nhà với tầng khác (hàng cảnh báo tầng, thông báo): đổi tầng theo tham số mới ngay trong lúc dựng
  const [syncedZoneParam, setSyncedZoneParam] = useState(requestedZoneId)
  if (requestedZoneId !== syncedZoneParam) {
    setSyncedZoneParam(requestedZoneId)
    if (requestedZoneId) setSelectedZoneId(requestedZoneId)
  }
  const detail = useHouseDetail(houseId, selectedZoneId)
  // Kỹ thuật viên nghĩ theo các nhà được giao, không theo farm: hàng lọc gồm mọi nhà được giao
  const assignedHouses = useAllHouses().houses
  const farmsQuery = useFarms()
  const farmName = (farmsQuery.data?.data ?? []).find(item => item._id === detail.house?.farm_id)?.name
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false)
  const [relaySelection, setRelaySelection] = useState<RelaySelection | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)

  const isSheetOpen = isFilterSheetOpen || relaySelection !== null
  const selectedController = relaySelection
    ? (detail.controllers.find(controller => controller._id === relaySelection.controllerId) ?? null)
    : null

  // ‹ về màn đã mở (Trang chủ, cảnh báo…); mở từ Nhà được giao thì về danh sách
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.dismissTo('/(tabs)/farms'))
  const returnTo = buildHouseReturnTo(houseId)

  const handleSelectZone = (zoneId: string) => {
    setSelectedZoneId(zoneId)
    if (userId) setLastZone(userId, houseId, zoneId)
  }

  // Đổi nhà thay màn hiện tại để nút ‹ không phải bấm qua nhiều nhà
  const handleSelectHouse = (nextHouseId: string) => {
    if (nextHouseId !== houseId) router.replace({ pathname: '/(tabs)/farms/[houseId]', params: { houseId: nextHouseId } })
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const retry = () => refetchVisibleQueries(queryClient)
  // Tab Cảnh báo lọc sẵn nhà này, hoặc tầng đang xem (hàng cảnh báo tầng)
  const openAlerts = (zoneId?: string) =>
    router.navigate({ pathname: '/(tabs)/alerts', params: { houseId, zoneId: zoneId ?? '', returnTo } })
  // Kỹ thuật viên không có tab Phân tích: Phân tích của nhà ở stack gốc
  const openAnalytics = (params: { tab?: 'birds' } = {}) =>
    router.navigate({ pathname: '/house-analytics', params: { houseId, zoneId: detail.zone?._id ?? '', returnTo, ...params } })
  // Thiết bị và tham số mở với tầng đang chọn: bộ điều khiển và tham số bên dưới là của tầng đó
  const openSettings = () =>
    router.push({ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId, zoneId: detail.zone?._id ?? '' } })

  const renderSensors = () => {
    if (detail.isSensorsLoading || detail.isZonesLoading) return <Skeleton width="100%" height={SENSOR_SKELETON_HEIGHT} />
    if (detail.isSensorsError || detail.isZonesError) {
      return <EmptyState message={t('Không tải được số đo')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (!detail.zone) return <EmptyState message={t('Nhà chưa có khu vực')} />
    if (detail.controllers.length === 0) {
      return (
        <EmptyState message={t('Zone chưa có thiết bị gửi dữ liệu')} actionLabel={t('Thêm thiết bị')} onAction={openSettings} />
      )
    }
    return <LiveSensorPanel telemetry={detail.telemetry} thresholds={detail.zone.thresholds} zoneAlerts={detail.zoneAlerts} />
  }

  // Chưa tìm được nhà (đang tải, lỗi, hoặc nhà đã bị xoá / thôi được giao)
  if (!detail.house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Nhà yến')} onBack={goBack} />
        <View style={styles.content}>
          {detail.isHouseLoading ? (
            <Skeleton width="100%" height={SENSOR_SKELETON_HEIGHT} />
          ) : (
            <EmptyState
              message={detail.isHouseError ? t('Không tải được') : t('Nhà này không còn trong danh sách được giao')}
              actionLabel={detail.isHouseError ? t('Thử lại') : undefined}
              onAction={detail.isHouseError ? retry : undefined}
            />
          )}
        </View>
      </View>
    )
  }

  const house = detail.house

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={<HeaderPicker title={house.name} caption={farmName} accessibilityLabel={house.name} />}
        right={
          <View style={styles.headerActions}>
            <BellButton />
            <IconButton icon={ChartLineIcon} label={t('Phân tích nhà yến này')} onPress={() => openAnalytics()} />
            <IconButton icon={GearSixIcon} label={t('Thiết bị và tham số')} onPress={openSettings} />
          </View>
        }
      />

      <View style={styles.filterArea}>
        <HouseZoneFilterBar
          houses={assignedHouses.length > 0 ? assignedHouses : [house]}
          house={house}
          onSelectHouse={handleSelectHouse}
          zones={detail.zones}
          zone={detail.zone}
          alertZoneIds={detail.alertZoneIds}
          onSelectZone={handleSelectZone}
          onSheetVisibleChange={setFilterSheetOpen}
        />
      </View>

      {/* Camera nằm ngoài vùng cuộn: kéo, phóng to video không lẫn với cuộn màn */}
      <View style={styles.cameraArea}>
        <HouseCameraPanel
          cameras={detail.cameras}
          today={detail.today}
          isLoading={detail.isCamerasLoading}
          isError={detail.isCamerasError}
          onRetry={retry}
          isActive={isFocused && !isSheetOpen}
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        // Màn này không có thanh tab (BottomTabBar tự ẩn): chỉ chừa vùng an toàn dưới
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
        <TechnicianHouseWork house={house} zones={detail.zones} onOpenAlerts={() => openAlerts()} onOpenDevices={openSettings} />
        <BirdCountStrip today={detail.today} onPress={() => openAnalytics({ tab: 'birds' })} />
        {detail.isZoneAlertsError && (
          <View style={styles.alertError}>
            <Text variant="small" weight="semiBold" color={palette.alert} style={styles.flex}>
              {t('Không tải được cảnh báo của tầng')}
            </Text>
            <Button variant="link" size="sm" label={t('Thử lại')} onPress={retry} />
          </View>
        )}
        {detail.zoneAlertCount > 0 && detail.zoneHighestSeverity && (
          <ZoneAlertRow
            count={detail.zoneAlertCount}
            severity={detail.zoneHighestSeverity}
            onPress={() => openAlerts(detail.zone?._id)}
          />
        )}
        {renderSensors()}
        <ActuatorSection
          controllers={detail.controllers}
          telemetry={detail.telemetry}
          zoneAlerts={detail.zoneAlerts}
          onSelectRelay={(controller, relay) => setRelaySelection({ controllerId: controller._id, relay })}
        />
        <HomeSection title={t('Ở nhà này')}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.fullBleed}
            contentContainerStyle={styles.shortcuts}
          >
            <ProfileShortcutCard
              icon={BasketIcon}
              title={t('Thu hoạch')}
              caption={t('Ghi lần thu')}
              onPress={() => router.push({ pathname: '/harvests', params: { houseId } })}
            />
            <ProfileShortcutCard
              icon={HeartbeatIcon}
              title={t('Đánh giá ngày')}
              caption={t('Sức khoẻ và báo cáo')}
              onPress={() => router.push({ pathname: '/health', params: { houseId } })}
            />
            <ProfileShortcutCard
              icon={LightbulbIcon}
              title={t('Khuyến nghị')}
              caption={t('Của nhà này')}
              onPress={() => router.push({ pathname: '/recommendations', params: { houseId } })}
            />
          </ScrollView>
        </HomeSection>
      </ScrollView>

      {/* Mỗi lần chọn relay dựng lại sheet để lựa chọn BẬT/TẮT bắt đầu từ trạng thái hiện tại */}
      <RelayControlSheet
        key={relaySelection ? `${relaySelection.controllerId}-${relaySelection.relay}` : 'closed'}
        controller={selectedController}
        relay={relaySelection?.relay ?? null}
        onClose={() => setRelaySelection(null)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  // Hàng lọc Nhà · Zone ngay dưới thanh tiêu đề
  filterArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },
  cameraArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  flex: { flex: 1 },
  alertError: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  // Hàng lối tắt cuộn ngang tràn tới mép màn
  fullBleed: { marginHorizontal: -Spacing.lg },
  shortcuts: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
})
