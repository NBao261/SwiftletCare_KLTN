import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircleIcon, GearSixIcon } from 'phosphor-react-native'
import { ExpertAlertsScreen } from '@/components/alert/ExpertAlertsScreen'
import { TechnicianAlertScopeBar } from '@/components/alert/TechnicianAlertScopeBar'
import { AcknowledgeSheet } from '@/components/alert/AcknowledgeSheet'
import { AlertFilterChips } from '@/components/alert/AlertFilterChips'
import { ALERT_ROW_HEIGHT, AlertRow } from '@/components/alert/AlertRow'
import { SeveritySummary } from '@/components/alert/SeveritySummary'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BellButton } from '@/components/common/BellButton'
import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useAlertRooms } from '@/hooks/alert/useAlertRooms'
import { useAlertsListData } from '@/hooks/alert/useAlertsListData'
import { useAlertsScope } from '@/hooks/alert/useAlertsScope'
import { useNewAlertIds } from '@/hooks/alert/useNewAlertIds'
import { useRefetchInvalidatedAlertLists } from '@/hooks/alert/useRefetchInvalidatedAlertLists'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { Alert } from '@/types'
import { ALERT_STATUS_TABS, type AlertStatusTab } from '@/utils/alertList.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Đồng hồ cho "3 phút trước" và đếm ngược nhắc lại
const CLOCK_INTERVAL_MS = 30 * 1000
const SKELETON_ROW_COUNT = 5
const ROW_GAP = Spacing.sm
// Giá trị "Tất cả" trong bảng chọn farm, nhà, khu vực
const ALL = '__all__'

// Tên tab trạng thái, cùng web
const STATUS_TAB_LABELS: Record<AlertStatusTab, string> = {
  open: 'Đang mở',
  ACTIVE: 'Chờ xác nhận',
  ACKNOWLEDGED: 'Đã xác nhận',
  RESOLVED: 'Đã xử lý',
  DISMISSED: 'Bác bỏ',
  all: 'Tất cả',
}

/** Cảnh báo – một danh sách, một lớp chi tiết (ALERT-FR-007…009, 013…015, EXPERT-FR-003), như trang Cảnh báo của web: hàng lọc
 * Trang trại · Nhà · Khu vực, dải tóm tắt theo mức là bộ lọc nhanh (màu giữ của mobile), tab trạng thái Đang mở · Chờ xác nhận (số) ·
 * Đã xác nhận · Đã xử lý · Bác bỏ · Tất cả, lọc loại, phán quyết; vuốt để xác nhận */
function AlertsOperationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const user = useAuthStore(state => state.user)
  const toast = useToastMessage()
  const scope = useAlertsScope()
  const { locate } = useAlertLocations()
  const isOpenTab = scope.statusTab === 'open'
  // Tab vẫn sống khi chuyển tab khác: chỉ tải lại định kỳ khi đang hiện
  const isFocused = useIsFocused()
  // Mở từ lối tắt (Trang chủ, màn nhà, Phân tích…) thì có nút ‹ quay về
  const returnBack = useReturnBack()
  const list = useAlertsListData(scope, isFocused)
  const newAlertIds = useNewAlertIds()
  const [acknowledgeTarget, setAcknowledgeTarget] = useState<Alert | null>(null)
  const [sheetKey, setSheetKey] = useState(0)
  const [isRefreshing, setRefreshing] = useState(false)
  const canAcknowledge = canPerform(user, 'acknowledgeAlert')
  const canEditSettings = canPerform(user, 'editNotificationSettings')
  // Kỹ thuật viên lọc theo nhà được giao (không có ô Trang trại) và có nút ✕ xoá lọc
  const isTechnician = canPerform(user, 'viewTechnicianWork')
  const zoneIds = scope.zones.map(zone => zone._id)

  useAlertRooms(scope.house?._id ?? null, zoneIds)

  // Cảnh báo mới / xác nhận / phán quyết chỉ đánh dấu danh sách cũ (invalidateAlertQueries): tab đang hiện thì tải lại ngay
  useRefetchInvalidatedAlertLists(isFocused)
  const hasFilter = Boolean(scope.type || scope.verdict || scope.severity)
  // Nút ✕ ở hàng lọc của chủ trại, như của kỹ thuật viên: có lọc gì thì hiện. Chỉ một farm thì farm luôn được chọn, không tính là lọc
  const hasScopeFilter = Boolean(
    (scope.hasMultipleFarms && scope.farmId !== null) || scope.house || scope.zoneId || hasFilter,
  )
  // Đang xem mọi farm thì hàng cảnh báo ghi thêm tên farm
  const isAllFarms = scope.farmId === null
  const getLocationText = (alert: Alert) => {
    const location = locate(alert)
    return isAllFarms && location.farmName ? `${location.farmName} › ${location.text}` : location.text
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await Promise.all([
        scope.isFarmsError ? scope.retryFarms() : null,
        queryClient.refetchQueries({ queryKey: ['alerts'], type: 'active' }),
      ])
    } finally {
      setRefreshing(false)
    }
  }

  // Hàm cố định cho mọi hàng để AlertRow (memo) không vẽ lại khi danh sách vẽ lại
  const openAcknowledge = useCallback((alert: Alert) => {
    setSheetKey(key => key + 1)
    setAcknowledgeTarget(alert)
  }, [])
  // Chạm hàng: mở trang chi tiết cảnh báo (chuyển trang, không mở sheet từ dưới lên); ‹ quay lại đúng chỗ đang xem của danh sách
  const openDetail = useCallback(
    (alert: Alert) => router.push({ pathname: '/alert/[alertId]', params: { alertId: alert._id } }),
    [],
  )

  const renderEmpty = () => {
    if (list.isListLoading) {
      return (
        <View style={styles.list}>
          {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} width="100%" height={ALERT_ROW_HEIGHT} delayMs={index * 75} />
          ))}
        </View>
      )
    }
    if (list.isListError) {
      return <EmptyState message={t('Không tải được cảnh báo')} actionLabel={t('Thử lại')} onAction={list.retryList} />
    }
    if (hasFilter) {
      return <EmptyState message={t('Không có cảnh báo khớp bộ lọc')} actionLabel={t('Xoá lọc')} onAction={scope.clearFilters} />
    }
    if (!isOpenTab) return <EmptyState message={t('Không có cảnh báo nào ở trạng thái này')} />
    return (
      <View style={[styles.allClear, { backgroundColor: palette.surface }]}>
        <CheckCircleIcon size={32} color={palette.houseHealthy} weight="fill" />
        <Text variant="body" weight="semiBold" center>
          {t('Mọi thứ đang ổn. Không có cảnh báo nào.')}
        </Text>
        <Button label={t('Xem đã xử lý')} variant="link" onPress={() => scope.selectStatusTab('RESOLVED')} />
      </View>
    )
  }

  const pendingTotal = list.pendingTotal
  const header = (
    <View style={styles.header}>
      {/* Phạm vi như bộ lọc Trang trại · Nhà · Zone của web; khu vực chọn được khi đang xem một nhà. Kỹ thuật viên: Nhà · Khu vực */}
      {isTechnician ? (
        <TechnicianAlertScopeBar scope={scope} />
      ) : (
        <ScopeFilterBar
          onClear={hasScopeFilter ? scope.clearAll : undefined}
          fields={[
            {
              key: 'farm',
              label: t('Trang trại'),
              value: scope.farm?.name ?? t('Tất cả trang trại'),
              sheetTitle: t('Chọn trang trại'),
              options: [
                ...(scope.hasMultipleFarms ? [{ id: ALL, label: t('Tất cả trang trại') }] : []),
                ...scope.farms.map(farm => ({ id: farm._id, label: farm.name })),
              ],
              selectedId: scope.farmId ?? ALL,
              onSelect: id => scope.selectFarm(id === ALL ? null : id),
              disabled: !scope.hasMultipleFarms,
            },
            {
              key: 'house',
              label: t('Nhà'),
              value: scope.house?.name ?? t('Tất cả nhà'),
              sheetTitle: t('Chọn nhà yến'),
              options: [
                { id: ALL, label: t('Tất cả nhà') },
                ...scope.houses.map(house => ({ id: house._id, label: house.name })),
              ],
              selectedId: scope.house?._id ?? ALL,
              onSelect: id => scope.selectHouse(id === ALL ? null : id),
              disabled: scope.farmId === null || scope.houses.length === 0,
            },
            {
              key: 'zone',
              label: t('Khu vực'),
              value: scope.zones.find(zone => zone._id === scope.zoneId)?.name ?? t('Tất cả'),
              sheetTitle: t('Chọn khu vực'),
              options: [
                { id: ALL, label: t('Tất cả khu vực') },
                ...scope.zones.map(zone => ({ id: zone._id, label: zone.name })),
              ],
              selectedId: scope.zoneId ?? ALL,
              onSelect: id => scope.selectZone(id === ALL ? null : id),
              disabled: !scope.house || scope.zones.length === 0,
            },
          ]}
        />
      )}
      <SeveritySummary
        counts={list.counts}
        selected={scope.severity}
        onToggle={scope.toggleSeverity}
        // Không tải được số thì dải vẫn hiện "_" và vẫn lọc được, không quay khung xương mãi
        isLoading={list.isListLoading || (list.counts === null && !list.isCountsError && !scope.isFarmsError)}
      />
      {/* Tab trạng thái như web; số chờ xác nhận ghi ngay trên tab */}
      <ChoiceChips
        isFullBleed
        options={ALERT_STATUS_TABS.map(id => ({
          id,
          label:
            id === 'ACTIVE' && pendingTotal !== null && pendingTotal > 0
              ? `${t(STATUS_TAB_LABELS[id])} (${pendingTotal})`
              : t(STATUS_TAB_LABELS[id]),
        }))}
        selectedId={scope.statusTab}
        onSelect={scope.selectStatusTab}
        accessibilityLabel={t('Trạng thái cảnh báo')}
      />
      <AlertFilterChips scope={scope} />
    </View>
  )

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          title={t('Cảnh báo')}
          onBack={returnBack}
          // Chuông như tab Trang trại, rồi nút cài đặt thông báo
          right={
            <View style={styles.headerActions}>
              <BellButton />
              {canEditSettings && (
                <IconButton
                  icon={GearSixIcon}
                  label={t('Cài đặt thông báo')}
                  onPress={() => router.push('/notification-settings')}
                />
              )}
            </View>
          }
        />
        {/* Hàng lọc ghim dưới tiêu đề (user, 04/12/2026, như tab Nhà yến của kỹ thuật viên): chỉ danh sách cảnh báo cuộn */}
        {header}
        <FlatList
          data={list.alerts}
          keyExtractor={alert => alert._id}
          renderItem={({ item }) => (
            <AlertRow
              alert={item}
              locationText={getLocationText(item)}
              now={now}
              isNew={newAlertIds.has(item._id)}
              onPress={openDetail}
              onAcknowledge={canAcknowledge ? openAcknowledge : undefined}
            />
          )}
          getItemLayout={(_data, index) => ({
            length: ALERT_ROW_HEIGHT + ROW_GAP,
            offset: (ALERT_ROW_HEIGHT + ROW_GAP) * index,
            index,
          })}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={renderEmpty()}
          // Phân trang ở server: cuộn gần cuối thì tự tải trang kế (có thể sang trạng thái/mức kế tiếp), không có nút "Xem thêm"
          // (MOBILE_GUIDE 3.1, như trang kiểm chứng của chuyên gia); đang tải thì vòng quay ở cuối danh sách
          ListFooterComponent={
            list.isFetchingNextPage ? <ActivityIndicator style={styles.footerSpinner} color={palette.textSecondary} /> : undefined
          }
          onEndReached={() => {
            if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage()
          }}
          onEndReachedThreshold={0.5}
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
        />

        <AcknowledgeSheet
          key={sheetKey}
          alert={acknowledgeTarget}
          onClose={() => setAcknowledgeTarget(null)}
          onDone={message => {
            setAcknowledgeTarget(null)
            toast.show(message)
          }}
        />
      </View>
      {toast.message && <Toast message={toast.message} bottomOffset={TAB_BAR_OVERLAP + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm },
  // Hàng lọc ghim: cùng lề ngang với danh sách để chip tràn mép (isFullBleed) đúng như khi còn nằm trong danh sách
  header: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.sm, gap: Spacing.md },
  list: { gap: ROW_GAP },
  separator: { height: ROW_GAP },
  flex: { flex: 1 },
  allClear: { alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.lg, padding: Spacing.xl },
  footerSpinner: { paddingVertical: Spacing.lg },
})

/** Chuyên gia mở màn riêng theo nghiệp vụ của mình (ExpertAlertsScreen); chủ trại và kỹ thuật viên mở màn trên */
export default function AlertsScreen() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewExpertQueue') ? <ExpertAlertsScreen /> : <AlertsOperationsScreen />
}
