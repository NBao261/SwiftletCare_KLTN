import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChartLineIcon, GearSixIcon } from 'phosphor-react-native'
import { BellButton } from '@/components/common/BellButton'
import { ActuatorSection } from '@/components/farm/ActuatorSection'
import { BirdCountStrip } from '@/components/farm/BirdCountStrip'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { HouseCameraPanel } from '@/components/farm/HouseCameraPanel'
import { HouseZoneFilterBar } from '@/components/farm/HouseZoneFilterBar'
import { LiveSensorPanel } from '@/components/farm/LiveSensorPanel'
import { RelayControlSheet } from '@/components/farm/RelayControlSheet'
import { ZoneAlertRow } from '@/components/farm/ZoneAlertRow'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseDetail } from '@/hooks/farm/useHouseDetail'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { RelayName } from '@/types'
import { t } from '@/utils/i18n.utils'
import { HouseExpertView } from '@/components/farm/HouseExpertView'
import { HouseTechnicianView } from '@/components/farm/HouseTechnicianView'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'

// Cao bằng lưới cảm biến 2 cột × 3 hàng (mỗi ô khoảng 82, 2 khoảng 8)
const SENSOR_SKELETON_HEIGHT = 262

interface RelaySelection {
  controllerId: string
  relay: RelayName
}

/** Màn B – nhà yến của một farm (mở bằng thẻ farm): tên farm ở thanh trên, hàng lọc Nhà ▾ · Zone ▾, camera ghim đầu, đàn chim hôm
 * nay, 6 ô cảm biến và relay của Zone đang chọn (VISION-FR-012/013, ENV-FR-005). Thiết bị và cài đặt ở ⚙ (Cài đặt nhà); sức khoẻ,
 * báo cáo và thu hoạch ở Trang chủ */

function HouseOperationsView() {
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
  // Mở lại cùng nhà với tầng khác (thẻ Trang chủ, hàng cảnh báo tầng): màn không dựng lại nên đổi tầng theo tham số mới,
  // ngay trong lúc dựng (không qua effect để khỏi vẽ một lần ở tầng cũ)
  const [syncedZoneParam, setSyncedZoneParam] = useState(requestedZoneId)
  if (requestedZoneId !== syncedZoneParam) {
    setSyncedZoneParam(requestedZoneId)
    if (requestedZoneId) setSelectedZoneId(requestedZoneId)
  }
  const detail = useHouseDetail(houseId, selectedZoneId)
  const { houses: farmHouses } = useOrderedHouses(detail.house?.farm_id ?? '')
  // Tên farm là tiêu đề màn: màn mở từ thẻ farm, hàng lọc bên dưới chọn nhà và Zone của farm đó
  const farmsQuery = useFarms()
  const farmName = (farmsQuery.data?.data ?? []).find(item => item._id === detail.house?.farm_id)?.name
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false)
  const [relaySelection, setRelaySelection] = useState<RelaySelection | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)

  const isSheetOpen = isFilterSheetOpen || relaySelection !== null
  const selectedController = relaySelection
    ? (detail.controllers.find(controller => controller._id === relaySelection.controllerId) ?? null)
    : null

  // ‹ về màn đã mở lối tắt (Trang chủ, cảnh báo…); mở từ thẻ farm thì về danh sách farm
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.dismissTo('/(tabs)/farms'))

  const handleSelectZone = (zoneId: string) => {
    setSelectedZoneId(zoneId)
    if (userId) setLastZone(userId, houseId, zoneId)
  }

  // Đổi nhà thay màn hiện tại để nút ‹ không phải bấm qua nhiều nhà
  const handleSelectHouse = (nextHouseId: string) => {
    if (nextHouseId !== houseId)
      router.replace({ pathname: '/(tabs)/farms/[houseId]', params: { houseId: nextHouseId } })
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
  // Tab Cảnh báo lọc sẵn nhà này (chuông) hoặc tầng đang xem (hàng cảnh báo tầng)
  const openAlerts = (zoneId?: string) =>
    router.navigate({
      pathname: '/(tabs)/alerts',
      params: { houseId, zoneId: zoneId ?? '', returnTo: buildHouseReturnTo(houseId) },
    })
  // Phân tích đúng nhà và tầng đang xem: dải chim mở tab Đàn chim, nút ở đầu màn mở tab đã xem lần trước
  const openAnalytics = (params: { tab?: 'birds' } = {}) =>
    router.navigate({
      pathname: '/(tabs)/analytics',
      params: { houseId, zoneId: detail.zone?._id ?? '', returnTo: buildHouseReturnTo(houseId), ...params },
    })
  // Cài đặt nhà mở với Zone đang chọn ở hàng lọc: các mục ngưỡng, hệ số, tham số phát hiện, bộ điều khiển là của Zone đó
  const openSettings = () =>
    router.push({ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId, zoneId: detail.zone?._id ?? '' } })

  const renderSensors = () => {
    if (detail.isSensorsLoading || detail.isZonesLoading) {
      return <Skeleton width="100%" height={SENSOR_SKELETON_HEIGHT} />
    }
    if (detail.isSensorsError || detail.isZonesError) {
      return <EmptyState message={t('Không tải được số đo')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (!detail.zone) return <EmptyState message={t('Nhà chưa có khu vực')} />
    if (detail.controllers.length === 0) return <EmptyState message={t('Zone chưa có thiết bị gửi dữ liệu')} />

    return (
      <LiveSensorPanel telemetry={detail.telemetry} thresholds={detail.zone.thresholds} zoneAlerts={detail.zoneAlerts} />
    )
  }

  // Chưa tìm được nhà (đang tải, lỗi, hoặc nhà đã bị xoá / mất quyền)
  if (!detail.house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Nhà yến')} onBack={goBack} />
        <View style={styles.content}>
          {detail.isHouseLoading ? (
            <Skeleton width="100%" height={SENSOR_SKELETON_HEIGHT} />
          ) : (
            <EmptyState
              message={detail.isHouseError ? t('Không tải được') : t('Không tìm thấy nhà yến')}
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
        leading={
          <HeaderPicker title={farmName ?? t('Trang trại')} accessibilityLabel={farmName ?? t('Trang trại')} />
        }
        right={
          <View style={styles.headerActions}>
            <BellButton />
            <IconButton icon={ChartLineIcon} label={t('Phân tích nhà yến này')} onPress={() => openAnalytics()} />
            <IconButton icon={GearSixIcon} label={t('Cài đặt nhà')} onPress={openSettings} />
          </View>
        }
      />

      <View style={styles.filterArea}>
        <HouseZoneFilterBar
          houses={farmHouses.length > 0 ? farmHouses : [house]}
          house={house}
          onSelectHouse={handleSelectHouse}
          zones={detail.zones}
          zone={detail.zone}
          alertZoneIds={detail.alertZoneIds}
          onSelectZone={handleSelectZone}
          onSheetVisibleChange={setFilterSheetOpen}
        />
      </View>

      {/* Camera nằm ngoài vùng cuộn nên luôn ở đầu màn */}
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
        <BirdCountStrip today={detail.today} onPress={() => openAnalytics({ tab: 'birds' })} />
        {detail.isZoneAlertsError && (
          <View style={styles.alertError}>
            <Text variant="small" weight="semiBold" color={palette.alert} style={styles.flex}>
              {t('Không tải được cảnh báo của tầng')}
            </Text>
            <Button variant="link" size="sm" label={t('Thử lại')} onPress={retry} />
          </View>
        )}
        {/* Nền cam loang như hàng cảnh báo ở màn nhà của chuyên gia và kỹ thuật viên (user, 04/12/2026) */}
        {detail.zoneAlertCount > 0 && detail.zoneHighestSeverity && (
          <ZoneAlertRow
            count={detail.zoneAlertCount}
            severity={detail.zoneHighestSeverity}
            onPress={() => openAlerts(detail.zone?._id)}
            isGradient
          />
        )}
        {renderSensors()}
        <ActuatorSection
          controllers={detail.controllers}
          telemetry={detail.telemetry}
          zoneAlerts={detail.zoneAlerts}
          onSelectRelay={(controller, relay) => setRelaySelection({ controllerId: controller._id, relay })}
        />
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
  // Khoảng dưới hàng lọc để khung camera không dính vào hàng lọc
  cameraArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  // Khoảng giữa các khối gọn hơn các màn khác để dải chim và cả lưới cảm biến nằm trong màn đầu
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  flex: { flex: 1 },
  alertError: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
})

/** Màn B – một nhà yến. Chuyên gia mở bản 2 tab (Giám sát · Cảnh báo & việc chờ, components/farm/HouseExpertView — ngoại lệ đã
 * chốt, user 01/12/2026); chủ trại và kỹ thuật viên giữ màn trên */
export default function HouseDetailScreen() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <HouseExpertView />
  // Kỹ thuật viên: màn riêng — việc ở nhà này trước, rồi giám sát và điều khiển tay
  if (canPerform(user, 'viewTechnicianWork')) return <HouseTechnicianView />
  return <HouseOperationsView />
}
