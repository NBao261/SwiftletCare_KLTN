import { useEffect, useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { CaretRightIcon, ChartLineIcon, ClockCounterClockwiseIcon, GearSixIcon } from 'phosphor-react-native'
import { RetryLine } from '@/components/common/RetryLine'
import { TechnicianActuatorSection } from '@/components/farm/TechnicianActuatorSection'
import { TechnicianBirdCountStrip } from '@/components/farm/TechnicianBirdCountStrip'
import { CurrentWeatherStrip } from '@/components/analytics/CurrentWeatherStrip'
import { TechnicianDeviceDetailSheet, type TechnicianSelectedDevice } from '@/components/farm/TechnicianDeviceDetailSheet'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { TechnicianHouseCameraPanel } from '@/components/farm/TechnicianHouseCameraPanel'
import { TechnicianLiveSensorPanel } from '@/components/farm/TechnicianLiveSensorPanel'
import { TechnicianRelayControlSheet } from '@/components/farm/TechnicianRelayControlSheet'
import { TechnicianDeviceSection } from '@/components/farm/TechnicianDeviceSection'
import { TechnicianHouseHistory } from '@/components/farm/TechnicianHouseHistory'
import { TechnicianHouseWork } from '@/components/farm/TechnicianHouseWork'
import { TechnicianZoneAlertRow } from '@/components/farm/TechnicianZoneAlertRow'
import { TechnicianZoneTabs } from '@/components/farm/TechnicianZoneTabs'
import { HomeLinkRow } from '@/components/home/HomeLinkRow'
import { HomeSection } from '@/components/home/HomeSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs, type UnderlineTabOption } from '@/components/ui/underline-tabs'
import { Radius, Spacing } from '@/constants/theme'
import { getScopeKey, useActiveAlertsOfScopes } from '@/hooks/alert/useActiveAlertsOfScopes'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarms } from '@/hooks/farm/useFarms'
import { useHouseDetail } from '@/hooks/farm/useHouseDetail'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useAuthStore } from '@/stores/authStore'
import { useFarmPrefsStore } from '@/stores/farmPrefsStore'
import type { CameraNode, RelayName, SensorNode } from '@/types'
import { sortAlerts } from '@/utils/alertList.utils'
import { getVietnamDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getHouseStageLabel } from '@/utils/label.utils'
import { buildHouseReturnTo } from '@/utils/navigation.utils'
import { canPerform } from '@/utils/permission.utils'
import { countDevicesByHouse, parseTechnicianHouseTab, type TechnicianHouseTab } from '@/utils/technicianHouse.utils'

// Cao bằng lưới cảm biến 2 cột × 3 hàng (mỗi ô khoảng 82, 2 khoảng 8)
const SENSOR_SKELETON_HEIGHT = 262
// Qua ngày mới thì đàn chim 7 ngày ở tab Lịch sử tải lại; kiểm mỗi phút là đủ
const CLOCK_INTERVAL_MS = 60_000
// Cao bằng dòng cảnh báo nền cam
const ALERT_SKELETON_HEIGHT = 56

// Thiết bị đang mở trong sheet chi tiết, tra theo id trong danh sách mới nhất (sau Tải lại trạng thái, trạng thái đổi theo);
// thiết bị không còn (gỡ, dời nhà) thì null, sheet đóng
function findSelectedDevice(
  key: { kind: TechnicianSelectedDevice['kind']; id: string } | null,
  controllers: SensorNode[],
  cameras: CameraNode[],
): TechnicianSelectedDevice | null {
  if (!key) return null
  if (key.kind === 'controller') {
    const device = controllers.find(controller => controller._id === key.id)
    return device ? { kind: 'controller', device } : null
  }
  const device = cameras.find(camera => camera._id === key.id)
  return device ? { kind: 'camera', device } : null
}

interface RelaySelection {
  controllerId: string
  relay: RelayName
}

/** Màn nhà của kỹ thuật viên (mở từ Nhà được giao, Trang chủ, cảnh báo), 3 tab như trang tài sản của các app kỹ thuật viên (user,
 * 03/12/2026), không có hàng lọc ở đầu màn: vào một nhà là làm ở nhà đó (đổi nhà thì quay lại Nhà được giao), hàng tab tầng nằm ngay
 * trên phần đổi theo tầng. "Việc": cảnh báo chờ xác nhận của nhà (dòng nền cam), ca của tôi, phiếu đang mở (AUTH-FR-014, OPS-FR-002).
 * "Thiết bị": camera mở sẵn (live stream, vẽ vòng đếm) và đàn chim hôm nay, môi trường của tầng (cảnh báo tầng, cảm biến, relay
 * điều khiển tay — ENV-FR-016/018), thiết bị của nhà (kiểm tra kết nối, đọc lại cảm biến, khởi động lại — FARM-FR-006/013). "Lịch sử":
 * trạng thái ngày, đàn chim 7 ngày, điều khiển tay của tầng, khuyến nghị, thu hoạch (TechnicianHouseHistory); kỹ thuật viên không có
 * màn Phân tích riêng. Tab mở sẵn: còn việc chờ thì Việc, không thì Thiết bị; ô cam trên tab đếm việc chờ và thiết bị mất kết nối.
 * ⚙ mở Thiết bị và tham số. Màn riêng của kỹ thuật viên, dùng chung các khối của màn nhà */
export function HouseTechnicianView() {
  const palette = usePalette()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  const isFocused = useIsFocused()
  const insets = useSafeAreaInsets()
  const {
    houseId,
    zoneId: requestedZoneId,
    tab: requestedTab,
  } = useLocalSearchParams<{ houseId: string; zoneId?: string; tab?: string }>()
  const today = getVietnamDate(useNow(CLOCK_INTERVAL_MS))
  // Mở nhà luôn ở tab đầu "Việc" như mọi hàng tab (user, 06/12/2026); link có ?tab thì mở tab đó
  const [tab, setTab] = useState<TechnicianHouseTab>(parseTechnicianHouseTab(requestedTab) ?? 'work')
  // Mở lại cùng nhà với tab khác (cảnh báo tỉ lệ về tổ mở tab Lịch sử): đổi tab theo tham số mới ngay trong lúc dựng
  const [syncedTabParam, setSyncedTabParam] = useState(requestedTab)
  if (requestedTab !== syncedTabParam) {
    setSyncedTabParam(requestedTab)
    const requested = parseTechnicianHouseTab(requestedTab)
    if (requested) setTab(requested)
  }
  const { userId } = useFarmPrefs()
  const setLastZone = useFarmPrefsStore(state => state.setLastZone)
  const setCameraCollapsed = useFarmPrefsStore(state => state.setCameraCollapsed)
  // Mở nhà nào camera cũng mở sẵn (user, 04/12/2026, thay cho thu gọn sẵn): thợ thu gọn thì chỉ gọn trong lần xem này, lần mở nhà
  // sau lại mở sẵn
  useEffect(() => {
    if (!userId) return
    setCameraCollapsed(userId, false)
  }, [userId, houseId, setCameraCollapsed])
  const [selectedZoneId, setSelectedZoneId] = useState<string | undefined>(requestedZoneId)
  // Mở lại cùng nhà với tầng khác (hàng cảnh báo tầng, thông báo): đổi tầng theo tham số mới ngay trong lúc dựng
  const [syncedZoneParam, setSyncedZoneParam] = useState(requestedZoneId)
  if (requestedZoneId !== syncedZoneParam) {
    setSyncedZoneParam(requestedZoneId)
    if (requestedZoneId) setSelectedZoneId(requestedZoneId)
  }
  const detail = useHouseDetail(houseId, selectedZoneId)
  // Xem lại phiên đếm đã ghi của nhà (VISION-FR-021) và nhật ký relay của tầng đang chọn (ENV-FR-031, ANALYTICS-FR-018): chỉ xem,
  // dùng chung trang với chủ trại; backend chỉ trả nhà được giao
  const user = useAuthStore(state => state.user)
  const canReplay = canPerform(user, 'viewCameraReplay') && detail.cameras.length > 0
  const relayLogZone = canPerform(user, 'viewRelayLog') ? detail.zone : null
  const openRelayLog = (zone: { _id: string; name: string }) =>
    router.push({ pathname: '/relay-log/[zoneId]', params: { zoneId: zone._id, zoneName: zone.name } })
  const farmsQuery = useFarms()
  const farmName = (farmsQuery.data?.data ?? []).find(item => item._id === detail.house?.farm_id)?.name
  // Cảnh báo chờ xác nhận của cả nhà (cùng khoá với useHouseDetail nên dùng chung cache): dòng nền cam ở đầu tab Việc, số trên tab
  const houseAlertsQuery = useActiveAlertsOfScopes([{ houseId }])
  const houseAlerts = houseAlertsQuery.byScopeKey.get(getScopeKey({ houseId }))
  const setAlertsPrefs = useFarmPrefsStore(state => state.setAlertsPrefs)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  // Phiếu đang mở của nhà (cùng khoá với TechnicianHouseWork): số trên tab Việc và tab mở mặc định
  const workOrdersQuery = useWorkOrders({ houseId, open: 'true' })
  const workOrderTotal = workOrdersQuery.data?.pages[0]?.meta?.total ?? workOrdersQuery.data?.pages[0]?.data.length
  const pendingWorkCount = (houseAlerts?.total ?? 0) + (workOrderTotal ?? 0)
  const offlineDeviceCount =
    countDevicesByHouse(detail.zones, sensorNodesQuery.data?.data ?? [], cameraNodesQuery.data?.data ?? []).get(houseId)
      ?.offline ?? 0
  const [selectedDeviceKey, setSelectedDeviceKey] = useState<{ kind: TechnicianSelectedDevice['kind']; id: string } | null>(null)
  const selectedDevice = findSelectedDevice(
    selectedDeviceKey,
    sensorNodesQuery.data?.data ?? [],
    cameraNodesQuery.data?.data ?? [],
  )
  const [relaySelection, setRelaySelection] = useState<RelaySelection | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)

  const isSheetOpen = relaySelection !== null || selectedDevice !== null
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
  // Dòng cảnh báo đầu màn: tab Cảnh báo lọc sẵn nhà, mở đúng tab "Chờ xác nhận" để số khớp danh sách, bỏ loại / mức / phán quyết đang lọc
  const openPendingAlerts = () => {
    if (userId) setAlertsPrefs(userId, { segment: 'ACTIVE', type: null, severity: null, verdict: null })
    openAlerts()
  }
  // Thiết bị và tham số mở với tầng đang chọn: bộ điều khiển và tham số bên dưới là của tầng đó
  const openSettings = () =>
    router.push({ pathname: '/(tabs)/farms/[houseId]/settings', params: { houseId, zoneId: detail.zone?._id ?? '' } })
  // Phân tích của nhà này (trang riêng, kỹ thuật viên không có tab Phân tích; 13/12/2026), mở trên Zone đang chọn
  const openAnalytics = () => router.push({ pathname: '/house-analytics', params: { houseId, zoneId: detail.zone?._id ?? '' } })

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
    return (
      <TechnicianLiveSensorPanel
        telemetry={detail.telemetry}
        thresholds={detail.zone.thresholds}
        zoneAlerts={detail.zoneAlerts}
      />
    )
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
  // Giai đoạn nhà cạnh tên farm, chỉ xem (FARM-FR-014): đang dẫn dụ thì đánh giá ngày không xét chỉ số đàn (BR-46). Nhà tạo trước chưa
  // có trường này là đã có chim, như web
  const stageLabel = getHouseStageLabel(house.stage ?? 'OCCUPIED')
  const headerCaption = [farmName, stageLabel].filter(Boolean).join(' · ')
  // Ô cam trên tab: số việc còn chờ (cảnh báo chờ xác nhận + phiếu đang mở) và số thiết bị mất kết nối
  const houseTabs: UnderlineTabOption<TechnicianHouseTab>[] = [
    { id: 'work', label: t('Việc'), count: pendingWorkCount },
    { id: 'devices', label: t('Thiết bị'), count: offlineDeviceCount },
    { id: 'history', label: t('Lịch sử') },
  ]

  // Dòng cảnh báo chờ xác nhận của cả nhà, nền cam loang như màn nhà chuyên gia (user, 03/12/2026); không có thì khung trắng, vẫn bấm được
  const renderHouseAlerts = () => {
    if (houseAlertsQuery.isLoading) return <Skeleton width="100%" height={ALERT_SKELETON_HEIGHT} radius={Radius.lg} />
    if (!houseAlerts) {
      return (
        <Card style={styles.summaryCard}>
          <RetryLine message={t('Không tải được cảnh báo')} onRetry={() => void retry()} />
        </Card>
      )
    }
    const highest = sortAlerts(houseAlerts.alerts)[0]
    if (!highest || houseAlerts.total === 0) {
      return (
        <Card
          style={[styles.summaryCard, styles.summaryRow]}
          onPress={() => openAlerts()}
          accessibilityHint={t('Mở tab Cảnh báo')}
        >
          <Text variant="body" color={palette.textSecondary} style={styles.flex}>
            {t('Nhà không có cảnh báo nào chờ xác nhận')}
          </Text>
          <CaretRightIcon size={16} color={palette.textSecondary} />
        </Card>
      )
    }
    return (
      <TechnicianZoneAlertRow
        count={houseAlerts.total}
        label={t('{count} cảnh báo chờ xác nhận', { count: houseAlerts.total })}
        severity={highest.severity}
        onPress={openPendingAlerts}
        isGradient
      />
    )
  }

  // Hàng tab tầng đặt ngay trên phần đổi theo tầng (user, 03/12/2026), không ở đầu màn; nhà chỉ có 1 tầng thì không hiện
  const zoneTabs = detail.zone ? (
    <TechnicianZoneTabs
      zones={detail.zones}
      selectedZoneId={detail.zone._id}
      alertZoneIds={detail.alertZoneIds}
      onSelect={handleSelectZone}
    />
  ) : null

  // Tab Việc: cảnh báo chờ xác nhận (dòng nền cam) rồi ca của tôi và phiếu đang mở
  const renderWorkTab = () => (
    <>
      {renderHouseAlerts()}
      <TechnicianHouseWork house={house} />
    </>
  )

  // Tab Thiết bị xếp theo mức ưu tiên (user, 03/12/2026): camera mở sẵn (thu gọn được thành thanh 48 px) và đàn chim hôm nay → môi
  // trường và điều khiển tay của tầng (tab tầng, cảnh báo tầng, cảm biến, relay) → thiết bị của nhà (kiểm tra kết nối, đọc lại cảm biến)
  const renderDevicesTab = () => (
    <>
      <View style={styles.cameraBlock}>
        <TechnicianHouseCameraPanel
          cameras={detail.cameras}
          today={detail.today}
          isLoading={detail.isCamerasLoading}
          isError={detail.isCamerasError}
          onRetry={retry}
          isActive={isFocused && !isSheetOpen && tab === 'devices'}
        />
        <TechnicianBirdCountStrip today={detail.today} onPress={() => setTab('history')} />
        {canReplay && (
          <Card style={styles.linkCard}>
            <HomeLinkRow
              icon={ClockCounterClockwiseIcon}
              title={t('Xem lại phiên đếm')}
              summary={t('Video phiên sáng và chiều của 15 ngày gần nhất')}
              onPress={() => router.push({ pathname: '/camera-replay', params: { houseId } })}
              accessibilityHint={t('Mở trang xem lại video phiên đếm')}
            />
          </Card>
        )}
      </View>
      <HomeSection title={detail.zone ? t('Môi trường · {zone}', { zone: detail.zone.name }) : t('Môi trường')}>
        {/* Trời ngoài nhà đặt trên số đo trong nhà để so, như web */}
        <CurrentWeatherStrip houseId={house._id} />
        {zoneTabs}
        {renderZoneEnvironment()}
      </HomeSection>
      <TechnicianDeviceSection
        house={house}
        zones={detail.zones}
        onOpenDevice={selected => setSelectedDeviceKey({ kind: selected.kind, id: selected.device._id })}
        onManage={openSettings}
      />
    </>
  )

  // Phần đổi theo tầng đang chọn: cảnh báo của tầng, 6 ô cảm biến, relay để điều khiển tay tại chỗ
  const renderZoneEnvironment = () => (
    <>
      {detail.isZoneAlertsError && (
        <View style={styles.alertError}>
          <Text variant="small" weight="semiBold" color={palette.alert} style={styles.flex}>
            {t('Không tải được cảnh báo của tầng')}
          </Text>
          <Button variant="link" size="sm" label={t('Thử lại')} onPress={retry} />
        </View>
      )}
      {detail.zoneAlertCount > 0 && detail.zoneHighestSeverity && (
        <TechnicianZoneAlertRow
          count={detail.zoneAlertCount}
          severity={detail.zoneHighestSeverity}
          onPress={() => openAlerts(detail.zone?._id)}
        />
      )}
      {renderSensors()}
      <TechnicianActuatorSection
        controllers={detail.controllers}
        telemetry={detail.telemetry}
        zoneAlerts={detail.zoneAlerts}
        onSelectRelay={(controller, relay) => setRelaySelection({ controllerId: controller._id, relay })}
        onOpenRelayLog={relayLogZone ? () => openRelayLog(relayLogZone) : undefined}
      />
    </>
  )

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={<HeaderPicker title={house.name} caption={headerCaption} accessibilityLabel={`${house.name}, ${stageLabel}`} />}
        right={
          // Không có chuông ở màn nhà, như màn nhà của chủ trại (user, 05/12/2026): việc và cảnh báo của nhà xem ở các tab bên dưới
          <View style={styles.headerActions}>
            <IconButton icon={ChartLineIcon} label={t('Phân tích nhà yến này')} onPress={openAnalytics} />
            <IconButton icon={GearSixIcon} label={t('Thiết bị và tham số')} onPress={openSettings} />
          </View>
        }
      />

      {/* Ba tab nằm ngoài vùng cuộn nên luôn thấy — thanh tab gạch chân dùng chung (components/ui/underline-tabs) */}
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
        {tab === 'work' && renderWorkTab()}
        {tab === 'devices' && renderDevicesTab()}
        {tab === 'history' && (
          <TechnicianHouseHistory house={house} zone={detail.zone} zones={detail.zones} today={today} zoneTabs={zoneTabs} />
        )}
      </ScrollView>

      {/* Mỗi lần chọn relay dựng lại sheet để lựa chọn BẬT/TẮT bắt đầu từ trạng thái hiện tại */}
      <TechnicianRelayControlSheet
        key={relaySelection ? `${relaySelection.controllerId}-${relaySelection.relay}` : 'closed'}
        controller={selectedController}
        relay={relaySelection?.relay ?? null}
        onClose={() => setRelaySelection(null)}
      />
      {/* Chi tiết thiết bị: chẩn đoán, khởi động lại (kết nối lại), cài lại Wi-Fi, bộ phận, cảnh báo và phiếu đang mở của thiết bị */}
      <TechnicianDeviceDetailSheet selected={selectedDevice} onClose={() => setSelectedDeviceKey(null)} houseName={house.name} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  flex: { flex: 1 },
  alertError: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  tabBar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },
  summaryCard: { paddingVertical: Spacing.md },
  cameraBlock: { gap: Spacing.sm },
  linkCard: { padding: 0, overflow: 'hidden' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
})
