import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { CaretRightIcon, ChartLineIcon, GearSixIcon } from 'phosphor-react-native'
import { refetchVisibleQueries } from '@/config/queryClient'
import { BellButton } from '@/components/common/BellButton'
import { RetryLine } from '@/components/common/RetryLine'
import { ActuatorSection } from '@/components/farm/ActuatorSection'
import { BirdCountStrip } from '@/components/farm/BirdCountStrip'
import { DeviceDetailSheet } from '@/components/farm/DeviceDetailSheet'
import { DeviceSection, type SelectedDevice } from '@/components/farm/DeviceSection'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { HouseCameraPanel } from '@/components/farm/HouseCameraPanel'
import { HouseYieldRow } from '@/components/farm/HouseYieldRow'
import { LiveSensorPanel } from '@/components/farm/LiveSensorPanel'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { ZoneSettingsSection } from '@/components/farm/ZoneSettingsSection'
import { ZoneTabs } from '@/components/farm/ZoneTabs'
import { ZoneAlertRow } from '@/components/farm/ZoneAlertRow'
import { HealthDayCard } from '@/components/health/HealthDayCard'
import { HomeSection } from '@/components/home/HomeSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { ExpertQueueSections } from '@/components/review/ExpertQueueSections'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useHousePendingVerdicts } from '@/hooks/alert/useHousePendingVerdicts'
import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseDetail } from '@/hooks/farm/useHouseDetail'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { CameraNode, ExpertQueueKind, SensorNode } from '@/types'
import { buildHouseReturnTo } from '@/utils/navigation.utils'
import type { SettingsSectionKind } from '@/utils/settingsSection.utils'
import { sortAlerts } from '@/utils/alertList.utils'
import { t } from '@/utils/i18n.utils'
import type { QueueGroupId } from '@/utils/pendingWork.utils'

// Cao bằng lưới cảm biến 2 cột × 3 hàng (mỗi ô khoảng 82, 2 khoảng 8)
const SENSOR_SKELETON_HEIGHT = 262
const ALERT_SKELETON_HEIGHT = 88
// Loại việc của chuyên gia nằm trong Cài đặt nhà: số trên nút ⚙
const SETTINGS_PENDING_KINDS: readonly ExpertQueueKind[] = ['parameter_review', 'coefficient_proposal', 'weather_proposal']
// Các nhóm việc ở tab 2 của màn nhà: mọi nhóm trừ cảnh báo chờ kết luận (đã nằm trong mục "Cảnh báo")
const HOUSE_QUEUE_GROUPS: readonly QueueGroupId[] = ['config_review', 'algorithm_tuning', 'periodic_closing']

type HouseTab = 'monitor' | 'tasks'

const parseHouseTab = (value: string | undefined): HouseTab => (value === 'tasks' ? 'tasks' : 'monitor')

// Thiết bị đang mở trong sheet, tra theo id trong danh sách hiện tại; thiết bị không còn trong nhà thì null, sheet đóng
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

/** Màn B của chuyên gia — một nhà yến chia 2 tab (user, 01/12/2026). "Giám sát": camera (live stream, số chim — VISION-FR-012/013),
 * đàn chim hôm nay, trạng thái ngày, sản lượng, bảng Zone, tab tầng, cảm biến, thiết bị chấp hành (chỉ xem), thiết bị, cài đặt zone
 * xem nhanh. "Cảnh báo & việc chờ": cảnh báo đang mở của nhà (chờ quyết định ghi trên hàng) và việc chờ chuyên gia của nhà, gom 3 nhóm
 * như Trang chủ, duyệt ngay trong sheet. ?tab=tasks mở thẳng tab thứ hai (dòng "việc chờ duyệt" ở thẻ nhà). Chủ trại và kỹ thuật
 * viên giữ màn B một trang (ngoại lệ đã chốt, MOBILE_GUIDE §2.1) */
export function HouseExpertView() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ houseId: string; zoneId?: string; tab?: string }>()
  const houseId = params.houseId
  const { userId } = useFarmPrefs()
  const setLastZone = useFarmPrefsStore(state => state.setLastZone)
  const [selectedZoneId, setSelectedZoneId] = useState<string | undefined>(params.zoneId)
  const [tab, setTab] = useState<HouseTab>(parseHouseTab(params.tab))
  // Mở lại cùng nhà với tầng / tab khác: màn không dựng lại nên đổi theo tham số mới ngay trong lúc dựng (không qua effect)
  const [syncedParams, setSyncedParams] = useState({ zoneId: params.zoneId, tab: params.tab })
  if (params.zoneId !== syncedParams.zoneId || params.tab !== syncedParams.tab) {
    setSyncedParams({ zoneId: params.zoneId, tab: params.tab })
    if (params.zoneId) setSelectedZoneId(params.zoneId)
    if (params.tab) setTab(parseHouseTab(params.tab))
  }
  const detail = useHouseDetail(houseId, selectedZoneId)
  const { houses: farmHouses } = useOrderedHouses(detail.house?.farm_id ?? '')
  // Thuộc từ 2 farm thì tên farm là dòng nhỏ phía trên tên nhà
  const farmsQuery = useFarms()
  const farms = farmsQuery.data?.data ?? []
  const farmName = farms.length > 1 ? farms.find(item => item._id === detail.house?.farm_id)?.name : undefined
  const [isHouseSheetOpen, setHouseSheetOpen] = useState(false)
  const [selectedDeviceKey, setSelectedDeviceKey] = useState<{ kind: SelectedDevice['kind']; id: string } | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)
  const pendingWork = usePendingWork()
  const toast = useToastMessage()
  // Mục "Cảnh báo" của tab 2: số cảnh báo chờ kiểm chứng của nhà — đúng số tab "Chờ kiểm chứng" của menu Cảnh báo lọc nhà này, và
  // cộng với các việc chờ khác ra đúng số trên tab "Cảnh báo & việc chờ" (user, 03/12/2026: không đếm thêm cảnh báo nào khác)
  const houseAlertsQuery = useHousePendingVerdicts(houseId, Boolean(detail.house))
  const setAlertsPrefs = useFarmPrefsStore(state => state.setAlertsPrefs)

  const selectedDevice = findSelectedDevice(selectedDeviceKey, detail.controllers, detail.cameras)
  const isSheetOpen = isHouseSheetOpen || selectedDevice !== null

  // ‹ về màn đã mở lối tắt (Trang chủ, cảnh báo…); mở từ danh sách nhà thì về danh sách nhà của farm
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.dismissTo('/(tabs)/farms'))

  const handleSelectZone = (zoneId: string) => {
    setSelectedZoneId(zoneId)
    if (userId) setLastZone(userId, houseId, zoneId)
  }

  // Đổi nhà thay màn hiện tại để nút ‹ không phải bấm qua nhiều nhà; giữ tab đang xem
  const handleSelectHouse = (nextHouseId: string) => {
    setHouseSheetOpen(false)
    if (nextHouseId !== houseId) router.replace({ pathname: '/(tabs)/farms/[houseId]', params: { houseId: nextHouseId, tab } })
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
  // Menu Cảnh báo lọc sẵn nhà này, mở đúng tab "Chờ kiểm chứng" (cùng danh sách với số ở màn nhà), bỏ loại / mức đang lọc
  const openPendingAlerts = () => {
    if (userId) setAlertsPrefs(userId, { verdict: 'pending', type: null, severity: null })
    router.navigate({
      pathname: '/(tabs)/alerts',
      params: { houseId, zoneId: '', returnTo: buildHouseReturnTo(houseId) },
    })
  }
  // Phân tích đúng nhà và tầng đang xem: dải chim mở tab Đàn chim, nút ở đầu màn mở tab đã xem lần trước
  const openAnalytics = (extra: { tab?: 'birds' } = {}) =>
    router.navigate({
      pathname: '/(tabs)/analytics',
      params: { houseId, zoneId: detail.zone?._id ?? '', returnTo: buildHouseReturnTo(houseId), ...extra },
    })
  const openSettings = () => router.push({ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId } })
  const settingsPendingCount = pendingWork.items.filter(
    item => item.houseId === houseId && SETTINGS_PENDING_KINDS.includes(item.kind),
  ).length
  // Số trên chip tab thứ hai: mọi việc chờ chuyên gia ở nhà này (cùng số với thẻ nhà)
  const houseTaskCount = pendingWork.summarize({ farmId: detail.house?.farm_id ?? null, houseId }).total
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

  // Một dòng tóm tắt (user, 03/12/2026): số cảnh báo chờ kiểm chứng của nhà, màu theo mức cao nhất; bấm mở menu Cảnh báo, tab "Chờ kiểm
  // chứng" của nhà này (danh sách, nút Bác bỏ / Xác nhận ở đó). Hết cảnh báo chờ thì khung trắng báo không có, vẫn bấm được
  const renderOpenAlerts = () => {
    if (houseAlertsQuery.isLoading) return <Skeleton width="100%" height={ALERT_SKELETON_HEIGHT} radius={Radius.lg} />
    if (houseAlertsQuery.isError || !houseAlertsQuery.data) {
      return (
        <Card style={styles.emptyCard}>
          <RetryLine message={t('Không tải được cảnh báo')} onRetry={() => void houseAlertsQuery.refetch()} />
        </Card>
      )
    }
    const { alerts, total } = houseAlertsQuery.data
    const highest = sortAlerts(alerts)[0]
    if (!highest || total === 0) {
      return (
        <Card style={[styles.emptyCard, styles.summaryRow]} onPress={openPendingAlerts} accessibilityHint={t('Mở tab Cảnh báo')}>
          <Text variant="body" color={palette.textSecondary} style={styles.flex}>
            {t('Nhà không có cảnh báo nào chờ kiểm chứng')}
          </Text>
          <CaretRightIcon size={16} color={palette.textSecondary} />
        </Card>
      )
    }
    return (
      <ZoneAlertRow
        count={total}
        label={t('{count} cảnh báo chờ kiểm chứng', { count: total })}
        severity={highest.severity}
        onPress={openPendingAlerts}
        isGradient
      />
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
  // Hai tab của màn nhà; số trên tab thứ hai là việc chờ chuyên gia ở nhà này
  const houseTabs: { id: HouseTab; label: string; count: number }[] = [
    { id: 'monitor', label: t('Giám sát'), count: 0 },
    // Số trên tab là việc chờ chuyên gia ở nhà này, gồm cả cảnh báo chờ kiểm chứng (cùng số với thẻ nhà)
    { id: 'tasks', label: t('Cảnh báo & việc chờ'), count: houseTaskCount },
  ]

  const renderMonitorTab = () => (
    <>
      <HouseCameraPanel
        cameras={detail.cameras}
        today={detail.today}
        isLoading={detail.isCamerasLoading}
        isError={detail.isCamerasError}
        onRetry={retry}
        isActive={isFocused && !isSheetOpen && tab === 'monitor'}
      />
      <BirdCountStrip today={detail.today} onPress={() => openAnalytics({ tab: 'birds' })} />
      {detail.zone && (
        <ZoneTabs
          zones={detail.zones}
          selectedZoneId={detail.zone._id}
          alertZoneIds={detail.alertZoneIds}
          onSelect={handleSelectZone}
        />
      )}
      {/* Không có dòng "n cảnh báo đang hiệu lực" ở đây: trùng tab "Cảnh báo & việc chờ" bên cạnh (user, 03/12/2026) */}
      {renderSensors()}
      {/* Trạng thái ngày và sản lượng nằm ngay dưới 6 ô cảm biến (user, 01/12/2026) */}
      <HealthDayCard houseId={house._id} />
      <HouseYieldRow farmId={house.farm_id} houseId={house._id} zoneIds={detail.zones.map(zone => zone._id)} />
      {/* Chuyên gia chỉ xem thiết bị chấp hành (không điều khiển relay, Report 3 §2.4) */}
      <ActuatorSection
        controllers={detail.controllers}
        telemetry={detail.telemetry}
        zoneAlerts={detail.zoneAlerts}
        onSelectRelay={() => undefined}
      />
      <DeviceSection
        controllers={detail.controllers}
        cameras={detail.cameras}
        onSelect={selected => setSelectedDeviceKey({ kind: selected.kind, id: selected.device._id })}
      />
      {detail.zone && <ZoneSettingsSection zone={detail.zone} house={house} onOpenSettings={openSettingsSection} />}
    </>
  )

  const renderTasksTab = () => (
    <>
      <HomeSection title={t('Cảnh báo')}>
        <View style={styles.list}>{renderOpenAlerts()}</View>
      </HomeSection>
      {/* Đường kẻ mảnh ngăn các khung (user, 02/12/2026). Nhóm "Cảnh báo chờ kết luận" hiện cả cảnh báo đã đóng chưa kết luận (khung
          trên chỉ có cảnh báo đang mở), để số trên tab khớp nội dung */}
      <View style={[styles.divider, { backgroundColor: palette.divider }]} />
      {/* Bỏ khung "Cảnh báo chờ kết luận": các cảnh báo đó đã ở mục "Cảnh báo" phía trên, có 2 nút Bác bỏ / Xác nhận (user, 03/12/2026) */}
      <ExpertQueueSections
        farmIds={[house.farm_id]}
        houseId={house._id}
        groupIds={HOUSE_QUEUE_GROUPS}
        onDone={toast.show}
        returnTo={buildHouseReturnTo(house._id)}
      />
    </>
  )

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
      {/* Hai tab của màn nhà nằm ngoài vùng cuộn nên luôn thấy — thanh tab gạch chân dùng chung (components/ui/underline-tabs) */}
      <View style={styles.tabBar}>
        <UnderlineTabs options={houseTabs} selectedId={tab} onSelect={setTab} accessibilityLabel={t('Chọn phần của màn nhà')} />
      </View>
      <ScrollView
        // Đổi tab thì cuộn về đầu tab mới
        key={tab}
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
        {tab === 'monitor' ? renderMonitorTab() : renderTasksTab()}
      </ScrollView>

      <OptionSheet
        visible={isHouseSheetOpen}
        title={t('Chọn nhà yến')}
        options={farmHouses.map(item => ({ id: item._id, label: item.name }))}
        selectedId={houseId}
        onSelect={handleSelectHouse}
        onClose={() => setHouseSheetOpen(false)}
      />
      <DeviceDetailSheet selected={selectedDevice} onClose={() => setSelectedDeviceKey(null)} />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  tabBar: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.sm },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.md },
  list: { gap: Spacing.sm },
  emptyCard: { paddingVertical: Spacing.md },
  // Khung "không có cảnh báo" bấm được: chữ bên trái, mũi tên bên phải
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  divider: { height: BorderWidth.hairline },
})
