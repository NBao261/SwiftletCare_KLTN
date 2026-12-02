import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { CheckCircleIcon, FunnelSimpleIcon, GearSixIcon } from 'phosphor-react-native'
import { AcknowledgeSheet } from '@/components/alert/AcknowledgeSheet'
import { AlertFilterChips } from '@/components/alert/AlertFilterChips'
import { ALERT_ROW_HEIGHT, AlertRow } from '@/components/alert/AlertRow'
import { SeveritySummary } from '@/components/alert/SeveritySummary'
import { VERDICT_ALERT_ROW_HEIGHT, VerdictAlertRow } from '@/components/alert/VerdictAlertRow'
import { VerdictFilterBar } from '@/components/alert/VerdictFilterBar'
import { VerdictFilterSheet } from '@/components/alert/VerdictFilterSheet'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BellButton } from '@/components/common/BellButton'
import { FarmHousePickerSheet } from '@/components/common/FarmHousePickerSheet'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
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
import { useVerdictListData } from '@/hooks/alert/useVerdictListData'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { Alert } from '@/types'
import { splitHandledAlerts } from '@/utils/alertList.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Đồng hồ cho "3 phút trước" và đếm ngược nhắc lại
const CLOCK_INTERVAL_MS = 30 * 1000
const SKELETON_ROW_COUNT = 5
const ROW_GAP = Spacing.sm

// Một dòng của danh sách: cảnh báo, hoặc tiêu đề mục "Đã xử lý" (chuyên gia, tab Tất cả)
type ListRow = { kind: 'alert'; key: string; alert: Alert } | { kind: 'handledHeader'; key: string }

/** Cảnh báo – một danh sách, một lớp chi tiết (ALERT-FR-007…009, 013…015, EXPERT-FR-003; đặc tả "Trang Cảnh báo"):
 * dải tóm tắt theo mức là bộ lọc nhanh, đang hiệu lực / đã đóng, lọc tầng, loại, phán quyết, vuốt để xác nhận. Chuyên gia thấy trang
 * kiểm chứng như "Kiểm chứng cảnh báo" của web (web không có trang Cảnh báo cho chuyên gia): chỉ cảnh báo suy luận, tab kết luận,
 * lọc loại, mức, khu vực, tỷ lệ xác nhận đúng; chạm hàng mở chi tiết để Bác bỏ / Xác nhận đúng */
export default function AlertsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const user = useAuthStore(state => state.user)
  const toast = useToastMessage()
  const scope = useAlertsScope()
  const { locate } = useAlertLocations()
  const isResolved = scope.segment === 'resolved'
  // Tab vẫn sống khi chuyển tab khác: chỉ tải lại định kỳ khi đang hiện
  const isFocused = useIsFocused()
  // Mở từ lối tắt (Trang chủ, màn nhà, Phân tích…) thì có nút ‹ quay về
  const returnBack = useReturnBack()
  // Chuyên gia (canPerform viewExpertQueue) dùng trang kiểm chứng; chủ trại và kỹ thuật viên dùng danh sách theo trạng thái
  const isExpertView = scope.isExpert
  const statusList = useAlertsListData(scope, isFocused, !isExpertView)
  const verdictList = useVerdictListData(scope, isFocused, isExpertView)
  const list = isExpertView ? verdictList : statusList
  // Chuyên gia, tab Tất cả: còn hoạt động ở trên, mục "Đã xử lý" (hàng xám mờ) ở dưới (user, 03/12/2026); tab khác giữ một danh sách
  const listRows: ListRow[] = (() => {
    if (!isExpertView || verdictList.verdict !== 'any')
      return list.alerts.map(alert => ({ kind: 'alert', key: alert._id, alert }))
    const { active, handled } = splitHandledAlerts(list.alerts)
    return [
      ...active.map(alert => ({ kind: 'alert' as const, key: alert._id, alert })),
      ...(handled.length > 0 ? [{ kind: 'handledHeader' as const, key: 'handled-header' }] : []),
      ...handled.map(alert => ({ kind: 'alert' as const, key: alert._id, alert })),
    ]
  })()
  const newAlertIds = useNewAlertIds()
  const [acknowledgeTarget, setAcknowledgeTarget] = useState<Alert | null>(null)
  const [sheetKey, setSheetKey] = useState(0)
  const [isScopeSheetOpen, setScopeSheetOpen] = useState(false)
  // Sheet Bộ lọc của trang kiểm chứng (chuyên gia): loại, mức, khu vực
  const [isVerdictFilterOpen, setVerdictFilterOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const canAcknowledge = canPerform(user, 'acknowledgeAlert')
  const canEditSettings = canPerform(user, 'editNotificationSettings')
  const zoneIds = scope.zones.map(zone => zone._id)

  useAlertRooms(scope.house?._id ?? null, zoneIds)

  // Cảnh báo mới / xác nhận / phán quyết chỉ đánh dấu danh sách cũ (invalidateAlertQueries): tab đang hiện thì tải lại ngay
  useRefetchInvalidatedAlertLists(isFocused)
  const hasFilter = isExpertView ? verdictList.hasFilter : Boolean(scope.zoneId || scope.type || scope.verdict || scope.severity)
  // Phạm vi trên header: nhà › farm › tất cả. Đang xem mọi farm thì hàng cảnh báo ghi thêm tên farm
  const scopeTitle = scope.house?.name ?? (scope.farmId === null ? t('Tất cả trang trại') : t('Tất cả nhà'))
  const isAllFarms = scope.farmId === null
  const getLocationText = (alert: Alert) => {
    const location = locate(alert)
    return isAllFarms && location.farmName ? `${location.farmName} › ${location.text}` : location.text
  }
  // Hàng của trang kiểm chứng: chỉ farm (khi xem mọi farm) › nhà › tầng, không mã thiết bị
  const getPlaceText = (alert: Alert) => {
    const location = locate(alert)
    const parts = [isAllFarms ? location.farmName : null, location.houseName, location.zoneName].filter(Boolean)
    return parts.length > 0 ? parts.join(' › ') : '_'
  }
  // Hàng cao cố định theo kiểu hàng: trang kiểm chứng gọn hơn danh sách theo trạng thái
  const rowHeight = isExpertView ? VERDICT_ALERT_ROW_HEIGHT : ALERT_ROW_HEIGHT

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
  // Nút "Bác bỏ" / "Xác nhận" trên hàng chờ quyết định: vào trang chi tiết, sheet kết luận đó mở sẵn để ghi chú rồi lưu
  const openVerdict = useCallback(
    (alert: Alert, result: 'CONFIRMED' | 'REJECTED') =>
      router.push({ pathname: '/alert/[alertId]', params: { alertId: alert._id, verdict: result } }),
    [],
  )

  const renderEmpty = () => {
    if (list.isListLoading) {
      return (
        <View style={styles.list}>
          {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
            <Skeleton key={index} width="100%" height={rowHeight} delayMs={index * 75} />
          ))}
        </View>
      )
    }
    if (list.isListError) {
      return <EmptyState message={t('Không tải được cảnh báo')} actionLabel={t('Thử lại')} onAction={list.retryList} />
    }
    if (hasFilter) {
      return (
        <EmptyState
          message={t('Không có cảnh báo khớp bộ lọc')}
          actionLabel={t('Xoá lọc')}
          onAction={isExpertView ? scope.clearSubFilters : scope.clearFilters}
        />
      )
    }
    if (isExpertView) {
      const verdictEmptyMessage = {
        any: t('Chưa có cảnh báo nào'),
        pending: t('Không còn cảnh báo nào chờ quyết định'),
        confirmed: t('Chưa có cảnh báo nào được xác nhận đúng'),
        rejected: t('Chưa có cảnh báo nào bị bác bỏ'),
      }[verdictList.verdict]
      return <EmptyState message={verdictEmptyMessage} />
    }
    if (isResolved) return <EmptyState message={t('Chưa có cảnh báo nào đã đóng')} />
    return (
      <View style={[styles.allClear, { backgroundColor: palette.surface }]}>
        <CheckCircleIcon size={32} color={palette.houseHealthy} weight="fill" />
        <Text variant="body" weight="semiBold" center>
          {t('Mọi thứ đang ổn. Không có cảnh báo nào.')}
        </Text>
        <Button label={t('Xem đã đóng')} variant="link" onPress={() => scope.selectSegment('resolved')} />
      </View>
    )
  }

  const header = isExpertView ? (
    <View style={styles.header}>
      <VerdictFilterBar
        scope={scope}
        filter={verdictList.filter}
        verdict={verdictList.verdict}
        pendingCount={verdictList.pendingCount}
        hasFilter={verdictList.hasFilter}
      />
    </View>
  ) : (
    <View style={styles.header}>
      <SeveritySummary
        counts={statusList.counts}
        selected={scope.severity}
        onToggle={scope.toggleSeverity}
        // Không tải được số thì dải vẫn hiện "_" và vẫn lọc được, không quay khung xương mãi
        isLoading={statusList.isListLoading || (statusList.counts === null && !statusList.isCountsError && !scope.isFarmsError)}
      />
      <ChoiceChips
        isFullBleed
        options={[
          { id: 'active', label: t('Đang hiệu lực ({count})', { count: statusList.activeTotal ?? '_' }) },
          { id: 'resolved', label: t('Đã đóng') },
        ]}
        selectedId={scope.segment}
        onSelect={scope.selectSegment}
        accessibilityLabel={t('Trạng thái cảnh báo')}
      />
      <AlertFilterChips scope={scope} />
    </View>
  )

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View key={language} style={styles.screen}>
        <AppHeader
          onBack={returnBack}
          leading={
            <HeaderPicker
              title={scopeTitle}
              onPress={() => setScopeSheetOpen(true)}
              accessibilityLabel={t('{scope}, bấm để đổi phạm vi', { scope: scopeTitle })}
            />
          }
          // Chuông như tab Trang trại, rồi nút cài đặt thông báo
          right={
            <View style={styles.headerActions}>
              {/* Chuyên gia: loại, mức, khu vực gom vào sheet Bộ lọc; số trên nút là số bộ lọc đang bật */}
              {isExpertView && (
                <IconButton
                  icon={FunnelSimpleIcon}
                  label={t('Bộ lọc')}
                  onPress={() => setVerdictFilterOpen(true)}
                  badgeCount={
                    [verdictList.filter.type, verdictList.filter.level, verdictList.filter.zoneId].filter(Boolean).length
                  }
                />
              )}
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
          data={listRows}
          keyExtractor={row => row.key}
          renderItem={({ item: row }) => {
            if (row.kind === 'handledHeader') {
              return (
                <Text variant="body" weight="semiBold" color={palette.textSecondary} style={styles.handledHeader}>
                  {t('Đã xử lý')}
                </Text>
              )
            }
            const item = row.alert
            return isExpertView ? (
              <VerdictAlertRow
                alert={item}
                placeText={getPlaceText(item)}
                now={now}
                showsVerdict={verdictList.verdict === 'any'}
                onPress={openDetail}
                onVerdict={openVerdict}
              />
            ) : (
              <AlertRow
                alert={item}
                locationText={getLocationText(item)}
                now={now}
                isNew={newAlertIds.has(item._id)}
                onPress={openDetail}
                onAcknowledge={canAcknowledge ? openAcknowledge : undefined}
              />
            )
          }}
          // Trang kiểm chứng: hàng chờ quyết định có 2 nút nên cao hơn hàng đã kết luận — không khai chiều cao cố định
          getItemLayout={
            isExpertView
              ? undefined
              : (_data, index) => ({ length: rowHeight + ROW_GAP, offset: (rowHeight + ROW_GAP) * index, index })
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={header}
          ListEmptyComponent={renderEmpty()}
          // Phân trang ở server: cuộn gần cuối thì tự tải trang kế (có thể sang trạng thái/mức kế tiếp), không có nút "Xem thêm"
          // (user, 02/12/2026); đang tải thì vòng quay ở cuối danh sách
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

        {/* Bảng chọn dùng chung với Phân tích: chip farm (có "Tất cả") ở đầu, nhà của farm bên dưới (có "Tất cả nhà") */}
        <FarmHousePickerSheet
          visible={isScopeSheetOpen}
          onClose={() => setScopeSheetOpen(false)}
          farms={scope.farms}
          houseChoices={scope.houseChoices}
          selectedFarmId={scope.farmId}
          selectedHouseId={scope.house?._id ?? null}
          allowsAll
          onSelect={scope.selectPlace}
        />
        <VerdictFilterSheet
          visible={isExpertView && isVerdictFilterOpen}
          onClose={() => setVerdictFilterOpen(false)}
          scope={scope}
          filter={verdictList.filter}
          verdict={verdictList.verdict}
          hasFilter={verdictList.hasFilter}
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
  list: { gap: ROW_GAP },
  separator: { height: ROW_GAP },
  // Tiêu đề mục "Đã xử lý" cách nhóm trên rộng hơn khoảng giữa các hàng
  handledHeader: { paddingTop: Spacing.md },
  footerSpinner: { paddingVertical: Spacing.lg },
  flex: { flex: 1 },
  allClear: { alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.lg, padding: Spacing.xl },
})
