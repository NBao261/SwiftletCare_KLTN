import { useCallback, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircleIcon, FunnelSimpleIcon, GearSixIcon } from 'phosphor-react-native'
import { ExpertAlertsScreen } from '@/components/alert/ExpertAlertsScreen'
import { AcknowledgeSheet } from '@/components/alert/AcknowledgeSheet'
import { AlertFilterSheet, countAlertFilters } from '@/components/alert/AlertFilterSheet'
import { ALERT_ROW_HEIGHT, AlertRow } from '@/components/alert/AlertRow'
import { SeveritySummary } from '@/components/alert/SeveritySummary'
import { BellButton } from '@/components/common/BellButton'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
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
import { getAlertTypeLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Đồng hồ cho "3 phút trước" và đếm ngược nhắc lại
const CLOCK_INTERVAL_MS = 30 * 1000
const SKELETON_ROW_COUNT = 5
const ROW_GAP = Spacing.sm
const VERDICT_FILTER_LABELS = { pending: 'Chờ phán quyết', confirmed: 'Đã xác nhận đúng', rejected: 'Đã bác bỏ' } as const

// Tên tab trạng thái, cùng web
const STATUS_TAB_LABELS: Record<AlertStatusTab, string> = {
  // "Chưa xử lý" thay "Đang mở" (user, 06/12/2026): cảnh báo còn hiệu lực — chưa ai nhận hoặc đã nhận mà chưa xong
  open: 'Chưa xử lý',
  // "Chờ duyệt" thay "Chờ xác nhận" (user, 05/12/2026)
  ACTIVE: 'Chờ duyệt',
  ACKNOWLEDGED: 'Đã xác nhận',
  RESOLVED: 'Đã xử lý',
  // "Đã bác bỏ" thay "Bác bỏ" (user, 06/12/2026), cùng kiểu "Đã xử lý"
  DISMISSED: 'Đã bác bỏ',
  all: 'Tất cả',
}

/** Cảnh báo – một danh sách, một lớp chi tiết (ALERT-FR-007…009, 013…015, EXPERT-FR-003), như trang Cảnh báo của web: hàng lọc
 * Trang trại · Nhà · Khu vực, dải tóm tắt theo mức là bộ lọc nhanh (màu giữ của mobile), tab trạng thái trên một thanh kéo ngang
 * Chưa xử lý · Chờ duyệt (số) · Đã xác nhận · Đã xử lý · Đã bác bỏ · Tất cả, lọc loại, phán quyết; vuốt để xác nhận */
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
  // Kỹ thuật viên lọc theo nhà được giao (không có nhóm Trang trại trong bảng lọc)
  const isTechnician = canPerform(user, 'viewTechnicianWork')
  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false)
  const filterCount = countAlertFilters(scope, !isTechnician)
  const zoneIds = scope.zones.map(zone => zone._id)

  useAlertRooms(scope.house?._id ?? null, zoneIds)

  // Cảnh báo mới / xác nhận / phán quyết chỉ đánh dấu danh sách cũ (invalidateAlertQueries): tab đang hiện thì tải lại ngay
  useRefetchInvalidatedAlertLists(isFocused)
  const hasFilter = Boolean(scope.type || scope.verdict || scope.severity)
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
  // Dòng "Đang lọc" dưới dải mức: phạm vi, loại, phán quyết đang áp (mức thấy ngay ở dải mức)
  const zoneName = scope.zoneChoices.find(zone => zone.id === scope.zoneId)?.label
  const activeFilterText = [
    !isTechnician && scope.hasMultipleFarms ? scope.farm?.name : undefined,
    scope.house?.name,
    zoneName,
    scope.type ? getAlertTypeLabel(scope.type) : undefined,
    scope.verdict && scope.verdict !== 'any' ? t(VERDICT_FILTER_LABELS[scope.verdict]) : undefined,
  ]
    .filter(Boolean)
    .join(' · ')
  const clearAllFilters = () => scope.clearAll()

  // Đầu danh sách gọn (user, 05/12/2026): tab trạng thái gạch chân (6 trạng thái trên một thanh kéo ngang, 06/12/2026),
  // dải 4 mức, dòng "Đang lọc" khi có bộ lọc. Phạm vi, loại, phán quyết ở bảng Bộ lọc mở từ nút phễu trên thanh tiêu đề — như trang kiểm chứng của chuyên gia
  const header = (
    <View style={styles.header}>
      <UnderlineTabs<AlertStatusTab>
        options={ALERT_STATUS_TABS.map(id => ({
          id,
          label: t(STATUS_TAB_LABELS[id]),
          count: id === 'ACTIVE' ? (pendingTotal ?? 0) : 0,
        }))}
        selectedId={scope.statusTab}
        onSelect={scope.selectStatusTab}
        accessibilityLabel={t('Trạng thái cảnh báo')}
        isScrollable
      />
      <SeveritySummary
        counts={list.counts}
        selected={scope.severity}
        onToggle={scope.toggleSeverity}
        // Không tải được số thì dải vẫn hiện "_" và vẫn lọc được, không quay khung xương mãi
        isLoading={list.isListLoading || (list.counts === null && !list.isCountsError && !scope.isFarmsError)}
      />
      {activeFilterText !== '' && (
        <View style={styles.activeFilterRow}>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1} style={styles.flex}>
            {t('Đang lọc: {filters}', { filters: activeFilterText })}
          </Text>
          <Button label={t('Xoá lọc')} variant="link" onPress={clearAllFilters} />
        </View>
      )}
    </View>
  )

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          isTinted
          title={t('Cảnh báo')}
          onBack={returnBack}
          // Chuông như tab Trang trại, rồi nút cài đặt thông báo
          right={
            <View style={styles.headerActions}>
              {/* Phạm vi, trạng thái khác, loại, phán quyết gom vào bảng Bộ lọc; số trên nút là số bộ lọc đang bật */}
              <IconButton
                icon={FunnelSimpleIcon}
                label={t('Bộ lọc')}
                onPress={() => setFilterSheetOpen(true)}
                badgeCount={filterCount}
              />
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
          ListHeaderComponent={header}
          ListEmptyComponent={renderEmpty()}
          // Phân trang ở server: cuộn gần cuối hoặc bấm "Xem thêm" thì tải trang kế (có thể sang trạng thái/mức kế tiếp)
          ListFooterComponent={
            list.hasNextPage ? (
              <Button label={t('Xem thêm')} variant="link" loading={list.isFetchingNextPage} onPress={list.fetchNextPage} />
            ) : undefined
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

        <AlertFilterSheet
          visible={isFilterSheetOpen}
          onClose={() => setFilterSheetOpen(false)}
          scope={scope}
          showsFarm={!isTechnician}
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
  header: { gap: Spacing.md, marginBottom: Spacing.md },
  activeFilterRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  list: { gap: ROW_GAP },
  separator: { height: ROW_GAP },
  flex: { flex: 1 },
  allClear: { alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.lg, padding: Spacing.xl },
})

/** Chuyên gia mở màn riêng theo nghiệp vụ của mình (ExpertAlertsScreen); chủ trại và kỹ thuật viên mở màn trên */
export default function AlertsScreen() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewExpertQueue') ? <ExpertAlertsScreen /> : <AlertsOperationsScreen />
}
