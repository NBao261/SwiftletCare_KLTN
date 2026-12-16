import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChartLineIcon, ClockCounterClockwiseIcon, GearSixIcon } from 'phosphor-react-native'
import { CurrentWeatherStrip } from '@/components/analytics/CurrentWeatherStrip'
import { ActuatorSection } from '@/components/farm/ActuatorSection'
import { BirdCountStrip } from '@/components/farm/BirdCountStrip'
import { HouseCameraPanel } from '@/components/farm/HouseCameraPanel'
import { HouseWorkPanel } from '@/components/farm/HouseWorkPanel'
import { HouseZoneFilterBar } from '@/components/farm/HouseZoneFilterBar'
import { LiveSensorPanel } from '@/components/farm/LiveSensorPanel'
import { RelayControlSheet } from '@/components/farm/RelayControlSheet'
import { HomeLinkRow } from '@/components/home/HomeLinkRow'
import { AppHeader } from '@/components/layout/AppHeader'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useHouseDetail } from '@/hooks/farm/useHouseDetail'
import { useHouseWorkSummary } from '@/hooks/farm/useHouseWorkSummary'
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

// Hai tab của màn nhà chủ trại (user, 05/12/2026): Giám sát — camera, cảm biến, relay; Việc & cảnh báo — cảnh báo và phiếu đang mở
type HouseTab = 'devices' | 'work'

interface RelaySelection {
  controllerId: string
  relay: RelayName
}

/** Màn B – một nhà yến (mở bằng thẻ nhà trong danh sách nhà của farm): tên nhà ở thanh trên (không đổi nhà ở đây), hai tab Giám sát ·
 * Việc & cảnh báo (user, 05/12/2026; tab Việc & cảnh báo: components/farm/HouseWorkPanel). Tab Giám sát: camera ghim đầu, đàn chim
 * hôm nay, khối Môi trường với chọn Zone ▾ ngay trên cảnh báo của tầng và 6 ô cảm biến, rồi relay của Zone đang chọn
 * (VISION-FR-012/013, ENV-FR-005). Thiết bị và cài đặt ở ⚙ (Cài đặt nhà); sức khoẻ, báo cáo và thu hoạch ở Trang chủ */

function HouseOperationsView() {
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
  // ?tab=work mở thẳng tab Việc & cảnh báo; không có thì tab Thiết bị
  const [tab, setTab] = useState<HouseTab>(requestedTab === 'work' ? 'work' : 'devices')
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
  // Số việc trên tab: mọi việc của chủ trại ở nhà này (cùng query với khối trong tab nên không tải hai lần)
  const houseWork = useHouseWorkSummary(houseId, detail.house?.farm_id ?? '')
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false)
  const [relaySelection, setRelaySelection] = useState<RelaySelection | null>(null)
  const [isRefreshing, setRefreshing] = useState(false)

  const isSheetOpen = isFilterSheetOpen || relaySelection !== null
  const selectedController = relaySelection
    ? (detail.controllers.find(controller => controller._id === relaySelection.controllerId) ?? null)
    : null

  // ‹ về màn đã mở lối tắt (Trang chủ, cảnh báo…); mở từ thẻ nhà thì về danh sách nhà của farm, chưa biết farm thì về danh sách farm
  const returnBack = useReturnBack()
  const farmId = detail.house?.farm_id
  const goBack =
    returnBack ??
    (() =>
      farmId
        ? router.dismissTo({ pathname: '/(tabs)/farms/houses/[farmId]', params: { farmId } })
        : router.dismissTo('/(tabs)/farms'))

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
  // Phân tích đúng nhà và tầng đang xem: dải chim mở tab Đàn chim, nút ở đầu màn mở tab đã xem lần trước
  const openAnalytics = (params: { tab?: 'birds' } = {}) =>
    router.navigate({
      pathname: '/(tabs)/analytics',
      params: { houseId, zoneId: detail.zone?._id ?? '', returnTo: buildHouseReturnTo(houseId), ...params },
    })
  // Xem lại phiên đếm đã ghi của camera nhà này (VISION-FR-021): dòng ngay dưới dải đàn chim, nhà chưa có camera thì không hiện
  const user = useAuthStore(state => state.user)
  const canReplay = canPerform(user, 'viewCameraReplay') && detail.cameras.length > 0
  const openReplay = () => router.push({ pathname: '/camera-replay', params: { houseId } })
  // Nhật ký relay của Zone đang chọn (ENV-FR-031), cuối phần relay
  const canViewRelayLog = canPerform(user, 'viewRelayLog')
  const relayLogZone = detail.zone
  const openRelayLog = (zone: { _id: string; name: string }) =>
    router.push({ pathname: '/relay-log/[zoneId]', params: { zoneId: zone._id, zoneName: zone.name } })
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

    return <LiveSensorPanel telemetry={detail.telemetry} thresholds={detail.zone.thresholds} zoneAlerts={detail.zoneAlerts} />
  }

  // Chưa tìm được nhà (đang tải, lỗi, hoặc nhà đã bị xoá / mất quyền)
  if (!detail.house) {
    return (
      <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
        <AppHeader title={t('Nhà yến')} titleAlign="left" onBack={goBack} />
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
        title={house.name}
        // Tên nhà sát nút ‹ bên trái, dài thì cắt "…" trước cụm nút bên phải (user, 05/12/2026)
        titleAlign="left"
        right={
          // Không có chuông ở màn nhà (user, 05/12/2026): việc và cảnh báo của nhà xem ở tab Việc & cảnh báo
          <View style={styles.headerActions}>
            <IconButton icon={ChartLineIcon} label={t('Phân tích nhà yến này')} onPress={() => openAnalytics()} />
            <IconButton icon={GearSixIcon} label={t('Cài đặt nhà')} onPress={openSettings} />
          </View>
        }
      />

      {/* Hai tab nằm ngoài vùng cuộn nên luôn thấy — thanh tab gạch chân dùng chung */}
      <View style={styles.tabBar}>
        <UnderlineTabs
          options={[
            { id: 'devices', label: t('Giám sát') },
            { id: 'work', label: t('Việc & cảnh báo'), count: houseWork.workCount },
          ]}
          selectedId={tab}
          onSelect={setTab}
          accessibilityLabel={t('Chọn phần của nhà yến')}
        />
      </View>

      {tab === 'devices' ? (
        <>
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
            {canReplay && (
              <Card style={styles.linkCard}>
                <HomeLinkRow
                  icon={ClockCounterClockwiseIcon}
                  title={t('Xem lại phiên đếm')}
                  summary={t('Video phiên sáng và chiều của 15 ngày gần nhất')}
                  onPress={openReplay}
                  accessibilityHint={t('Mở trang xem lại video phiên đếm')}
                />
              </Card>
            )}
            {/* Khối Môi trường (user, 05/12/2026): chọn Zone ▾ nằm ngay trên 6 ô số đo; tổng cảnh báo của nhà ở tab Việc & cảnh báo */}
            <View style={styles.environment}>
              <View style={styles.environmentHeader}>
                <Text variant="body" weight="semiBold" accessibilityRole="header" style={styles.flex}>
                  {t('Môi trường')}
                </Text>
                <View style={styles.zonePicker}>
                  <HouseZoneFilterBar
                    zones={detail.zones}
                    zone={detail.zone}
                    alertZoneIds={detail.alertZoneIds}
                    onSelectZone={handleSelectZone}
                    onSheetVisibleChange={setFilterSheetOpen}
                  />
                </View>
              </View>
              {/* Trời ngoài nhà yến ngay trên số đo trong nhà để so (ANALYTICS-FR-013) */}
              <CurrentWeatherStrip houseId={house._id} />
              {renderSensors()}
            </View>
            <ActuatorSection
              controllers={detail.controllers}
              telemetry={detail.telemetry}
              zoneAlerts={detail.zoneAlerts}
              onSelectRelay={(controller, relay) => setRelaySelection({ controllerId: controller._id, relay })}
              onOpenRelayLog={canViewRelayLog && relayLogZone ? () => openRelayLog(relayLogZone) : undefined}
            />
          </ScrollView>
        </>
      ) : (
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
          <HouseWorkPanel house={house} />
        </ScrollView>
      )}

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
  linkCard: { padding: 0, overflow: 'hidden' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  tabBar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },
  // Khối Môi trường: tiêu đề + chọn Zone ở bên phải, rồi cảnh báo của tầng và các ô cảm biến
  environment: { gap: Spacing.sm },
  environmentHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  // Chip Zone co lại khi tên dài, không đẩy tiêu đề ra ngoài
  zonePicker: { flexShrink: 1 },
  // Khoảng dưới thanh tab để khung camera không dính vào thanh tab
  cameraArea: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  // Khoảng giữa các khối gọn hơn các màn khác để dải chim và cả lưới cảm biến nằm trong màn đầu
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  flex: { flex: 1 },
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
