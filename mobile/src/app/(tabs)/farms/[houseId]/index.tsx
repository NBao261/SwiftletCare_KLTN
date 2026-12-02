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
import { DeviceDetailSheet } from '@/components/farm/DeviceDetailSheet'
import { DeviceSection, type SelectedDevice } from '@/components/farm/DeviceSection'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { HouseCameraPanel } from '@/components/farm/HouseCameraPanel'
import { HouseExpertView } from '@/components/farm/HouseExpertView'
import { HouseYieldRow } from '@/components/farm/HouseYieldRow'
import { LiveSensorPanel } from '@/components/farm/LiveSensorPanel'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { RelayControlSheet } from '@/components/farm/RelayControlSheet'
import { ZoneAlertRow } from '@/components/farm/ZoneAlertRow'
import { ZoneSettingsSection } from '@/components/farm/ZoneSettingsSection'
import { ZoneTabs } from '@/components/farm/ZoneTabs'
import { HealthDayCard } from '@/components/health/HealthDayCard'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { Spacing } from '@/constants/theme'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseDetail } from '@/hooks/farm/useHouseDetail'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import type { CameraNode, ExpertQueueKind, RelayName, SensorNode } from '@/types'
import type { SettingsSectionKind } from '@/utils/settingsSection.utils'
import { t } from '@/utils/i18n.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'

// Cao bằng lưới cảm biến 2 cột × 3 hàng (mỗi ô khoảng 82, 2 khoảng 8)
const SENSOR_SKELETON_HEIGHT = 262
// Loại việc của chuyên gia nằm trong Cài đặt nhà
const SETTINGS_PENDING_KINDS: readonly ExpertQueueKind[] = ['parameter_review', 'coefficient_proposal', 'weather_proposal']

interface RelaySelection {
  controllerId: string
  relay: RelayName
}

/** Màn B – một nhà yến: camera ghim đầu, đàn chim hôm nay, tab tầng, 6 ô cảm biến, thiết bị (VISION-FR-012/013, ENV-FR-005) */
// Thiết bị đang mở trong sheet, tra theo id trong danh sách hiện tại; thiết bị không còn trong nhà (gỡ, chuyển) thì null, sheet đóng
function findSelectedDevice(
  key: { kind: SelectedDevice['kind']; id: string } | null,
  controllers: SensorNode[],
  cameras: CameraNode[],
): SelectedDevice | null {
  if (!key) return null
  if (key.kind === 'controller') {
    const device = controllers.find(controller => controller._id === key.id)
    return device ? { kind: 'controller', device } : null
  }
  const device = cameras.find(camera => camera._id === key.id)
  return device ? { kind: 'camera', device } : null
}

// Màn B của chủ trại và kỹ thuật viên: một trang cuộn (camera ghim đầu, rồi các khối)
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
  // Thuộc từ 2 farm thì tên farm là dòng nhỏ phía trên tên nhà, như tiêu đề màn Phân tích
  const farmsQuery = useFarms()
  const farms = farmsQuery.data?.data ?? []
  const farmName = farms.length > 1 ? farms.find(item => item._id === detail.house?.farm_id)?.name : undefined
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [relaySelection, setRelaySelection] = useState<RelaySelection | null>(null)
  // Chỉ giữ loại + id thiết bị đang mở; sheet tra lại thiết bị từ danh sách mới nhất mỗi lần vẽ nên trạng thái, cấu hình, heartbeat
  // cập nhật (socket, tải lại) hiện ngay trong sheet, không đứng ở bản chụp lúc bấm
  const [selectedDeviceKey, setSelectedDeviceKey] = useState<{ kind: SelectedDevice['kind']; id: string } | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)

  const selectedDevice = findSelectedDevice(selectedDeviceKey, detail.controllers, detail.cameras)
  const isSheetOpen = isHouseSheetOpen || relaySelection !== null || selectedDevice !== null
  const selectedController = relaySelection
    ? (detail.controllers.find(controller => controller._id === relaySelection.controllerId) ?? null)
    : null

  // ‹ về màn đã mở lối tắt (Trang chủ, cảnh báo…); mở từ danh sách nhà thì về danh sách nhà của farm
  const returnBack = useReturnBack()
  const pendingWork = usePendingWork()
  const toast = useToastMessage()
  const goBack = returnBack ?? (() => router.dismissTo('/(tabs)/farms'))

  const handleSelectZone = (zoneId: string) => {
    setSelectedZoneId(zoneId)
    if (userId) setLastZone(userId, houseId, zoneId)
  }

  // Đổi nhà thay màn hiện tại để nút ‹ không phải bấm qua nhiều nhà
  const handleSelectHouse = (nextHouseId: string) => {
    setHouseSheetOpen(false)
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
  const openSettings = () => router.push({ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId } })
  // Số việc của chuyên gia nằm trong Cài đặt nhà (thay đổi chờ duyệt, gợi ý hệ số, đề xuất luật thời tiết): số trên nút ⚙
  const settingsPendingCount = pendingWork.items.filter(
    item => item.houseId === houseId && SETTINGS_PENDING_KINDS.includes(item.kind),
  ).length
  // Từ nút ⋮ của khối Cài đặt zone: mở đúng mục, đúng tầng đang xem; edit = mở sẵn chế độ sửa
  const openSettingsSection = (section: SettingsSectionKind, isEditing: boolean) =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId, section, zoneId: detail.zone?._id, edit: isEditing ? '1' : undefined },
    })

  const renderSensors = () => {
    if (detail.isSensorsLoading || detail.isZonesLoading) {
      return <Skeleton width="100%" height={SENSOR_SKELETON_HEIGHT} />
    }
    if (detail.isSensorsError || detail.isZonesError) {
      return <EmptyState message={t('Không tải được số đo')} actionLabel={t('Thử lại')} onAction={retry} />
    }
    if (!detail.zone) return <EmptyState message={t('Nhà chưa có khu vực')} />
    if (detail.controllers.length === 0) return <EmptyState message={t('Zone chưa có thiết bị gửi dữ liệu')} />

    return <LiveSensorPanel telemetry={detail.telemetry} thresholds={detail.zone.thresholds} zoneAlerts={detail.zoneAlerts} />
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
          <HeaderPicker
            title={house.name}
            caption={farmName}
            onPress={farmHouses.length > 1 ? () => setHouseSheetOpen(true) : undefined}
            accessibilityLabel={farmHouses.length > 1 ? t('{house}, bấm để đổi nhà', { house: house.name }) : house.name}
          />
        }
        right={
          <View style={styles.headerActions}>
            <BellButton />
            <IconButton icon={ChartLineIcon} label={t('Phân tích nhà yến này')} onPress={() => openAnalytics()} />
            <IconButton icon={GearSixIcon} label={t('Cài đặt nhà')} onPress={openSettings} badgeCount={settingsPendingCount} />
          </View>
        }
      />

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
        <HealthDayCard houseId={house._id} />
        <HouseYieldRow farmId={house.farm_id} houseId={house._id} zoneIds={detail.zones.map(zone => zone._id)} />
        {detail.zone && (
          <ZoneTabs
            zones={detail.zones}
            selectedZoneId={detail.zone._id}
            alertZoneIds={detail.alertZoneIds}
            onSelect={handleSelectZone}
          />
        )}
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
        <DeviceSection
          controllers={detail.controllers}
          cameras={detail.cameras}
          onSelect={selected => setSelectedDeviceKey({ kind: selected.kind, id: selected.device._id })}
        />
        {detail.zone && <ZoneSettingsSection zone={detail.zone} house={house} onOpenSettings={openSettingsSection} />}
      </ScrollView>

      <OptionSheet
        visible={isHouseSheetOpen}
        title={t('Chọn nhà yến')}
        options={farmHouses.map(item => ({ id: item._id, label: item.name }))}
        selectedId={houseId}
        onSelect={handleSelectHouse}
        onClose={() => setHouseSheetOpen(false)}
      />
      {/* Mỗi lần chọn relay dựng lại sheet để lựa chọn BẬT/TẮT bắt đầu từ trạng thái hiện tại */}
      <RelayControlSheet
        key={relaySelection ? `${relaySelection.controllerId}-${relaySelection.relay}` : 'closed'}
        controller={selectedController}
        relay={relaySelection?.relay ?? null}
        onClose={() => setRelaySelection(null)}
      />
      <DeviceDetailSheet selected={selectedDevice} onClose={() => setSelectedDeviceKey(null)} />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  // Khoảng dưới thanh tiêu đề để khung camera không dính vào tiêu đề
  cameraArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  // Khoảng giữa các khối gọn hơn các màn khác để dải chim, sản lượng, tab tầng và cả lưới cảm biến nằm trong màn đầu
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  flex: { flex: 1 },
  alertError: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
})

/** Màn B – một nhà yến. Chuyên gia mở bản 2 tab (Giám sát · Cảnh báo & việc chờ, components/farm/HouseExpertView — ngoại lệ đã
 * chốt, user 01/12/2026); chủ trại và kỹ thuật viên giữ một trang cuộn */
export default function HouseDetailScreen() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewExpertQueue') ? <HouseExpertView /> : <HouseOperationsView />
}
