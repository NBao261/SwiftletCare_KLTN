import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { FunnelSimpleIcon, GearSixIcon } from 'phosphor-react-native'
import { VERDICT_ALERT_ROW_HEIGHT, VerdictAlertRow } from '@/components/alert/VerdictAlertRow'
import { VerdictFilterBar } from '@/components/alert/VerdictFilterBar'
import { VerdictFilterSheet } from '@/components/alert/VerdictFilterSheet'
import { BellButton } from '@/components/common/BellButton'
import { FarmHousePickerSheet } from '@/components/common/FarmHousePickerSheet'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useAlertRooms } from '@/hooks/alert/useAlertRooms'
import { useAlertsScope } from '@/hooks/alert/useAlertsScope'
import { useRefetchInvalidatedAlertLists } from '@/hooks/alert/useRefetchInvalidatedAlertLists'
import { useVerdictListData } from '@/hooks/alert/useVerdictListData'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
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

/** Tab Cảnh báo của chuyên gia (EXPERT-FR-003), màn riêng theo nghiệp vụ kiểm chứng, như "Kiểm chứng cảnh báo" của web (web không có
 * trang Cảnh báo cho chuyên gia): chỉ cảnh báo suy luận, tab kết luận, lọc loại, mức, khu vực, tỷ lệ xác nhận đúng; chạm hàng mở chi
 * tiết để Bác bỏ / Xác nhận đúng. Chủ trại và kỹ thuật viên dùng màn của route (app/(tabs)/alerts) */
export function ExpertAlertsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const user = useAuthStore(state => state.user)
  const scope = useAlertsScope()
  const { locate } = useAlertLocations()
  // Tab vẫn sống khi chuyển tab khác: chỉ tải lại định kỳ khi đang hiện
  const isFocused = useIsFocused()
  // Mở từ lối tắt (Trang chủ, màn nhà, Phân tích…) thì có nút ‹ quay về
  const returnBack = useReturnBack()
  const list = useVerdictListData(scope, isFocused, true)
  // Tab Tất cả: còn hoạt động ở trên, mục "Đã xử lý" (hàng xám mờ) ở dưới (user, 03/12/2026); tab khác giữ một danh sách
  const listRows: ListRow[] = (() => {
    if (list.verdict !== 'any') return list.alerts.map(alert => ({ kind: 'alert', key: alert._id, alert }))
    const { active, handled } = splitHandledAlerts(list.alerts)
    return [
      ...active.map(alert => ({ kind: 'alert' as const, key: alert._id, alert })),
      ...(handled.length > 0 ? [{ kind: 'handledHeader' as const, key: 'handled-header' }] : []),
      ...handled.map(alert => ({ kind: 'alert' as const, key: alert._id, alert })),
    ]
  })()
  const [isScopeSheetOpen, setScopeSheetOpen] = useState(false)
  // Sheet Bộ lọc của trang kiểm chứng (chuyên gia): loại, mức, khu vực
  const [isVerdictFilterOpen, setVerdictFilterOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const canEditSettings = canPerform(user, 'editNotificationSettings')
  const zoneIds = scope.zones.map(zone => zone._id)

  useAlertRooms(scope.house?._id ?? null, zoneIds)

  // Cảnh báo mới / xác nhận / phán quyết chỉ đánh dấu danh sách cũ (invalidateAlertQueries): tab đang hiện thì tải lại ngay
  useRefetchInvalidatedAlertLists(isFocused)
  const hasFilter = list.hasFilter
  // Phạm vi trên header: nhà › farm › tất cả. Đang xem mọi farm thì hàng cảnh báo ghi thêm tên farm
  const scopeTitle = scope.house?.name ?? (scope.farmId === null ? t('Tất cả trang trại') : t('Tất cả nhà'))
  const isAllFarms = scope.farmId === null
  // Hàng của trang kiểm chứng: chỉ farm (khi xem mọi farm) › nhà › tầng, không mã thiết bị
  const getPlaceText = (alert: Alert) => {
    const location = locate(alert)
    const parts = [isAllFarms ? location.farmName : null, location.houseName, location.zoneName].filter(Boolean)
    return parts.length > 0 ? parts.join(' › ') : '_'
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
            <Skeleton key={index} width="100%" height={VERDICT_ALERT_ROW_HEIGHT} delayMs={index * 75} />
          ))}
        </View>
      )
    }
    if (list.isListError) {
      return <EmptyState message={t('Không tải được cảnh báo')} actionLabel={t('Thử lại')} onAction={list.retryList} />
    }
    if (hasFilter) {
      return (
        <EmptyState message={t('Không có cảnh báo khớp bộ lọc')} actionLabel={t('Xoá lọc')} onAction={scope.clearSubFilters} />
      )
    }
    const verdictEmptyMessage = {
      any: t('Chưa có cảnh báo nào'),
      pending: t('Không còn cảnh báo nào chờ quyết định'),
      confirmed: t('Chưa có cảnh báo nào được xác nhận đúng'),
      rejected: t('Chưa có cảnh báo nào bị bác bỏ'),
    }[list.verdict]
    return <EmptyState message={verdictEmptyMessage} />
  }

  const header = (
    <View style={styles.header}>
      <VerdictFilterBar
        scope={scope}
        filter={list.filter}
        verdict={list.verdict}
        pendingCount={list.pendingCount}
        hasFilter={list.hasFilter}
      />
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
              <IconButton
                icon={FunnelSimpleIcon}
                label={t('Bộ lọc')}
                onPress={() => setVerdictFilterOpen(true)}
                badgeCount={[list.filter.type, list.filter.level, list.filter.zoneId].filter(Boolean).length}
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
        {/* Hàng lọc ghim dưới tiêu đề (user, 04/12/2026, như tab Nhà yến của kỹ thuật viên): chỉ danh sách cảnh báo cuộn */}
        {header}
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
            return (
              <VerdictAlertRow
                alert={item}
                placeText={getPlaceText(item)}
                now={now}
                showsVerdict={list.verdict === 'any'}
                onPress={openDetail}
                onVerdict={openVerdict}
              />
            )
          }}
          // Hàng chờ quyết định có 2 nút nên cao hơn hàng đã kết luận — không khai chiều cao cố định
          ItemSeparatorComponent={() => <View style={styles.separator} />}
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
          visible={isVerdictFilterOpen}
          onClose={() => setVerdictFilterOpen(false)}
          scope={scope}
          filter={list.filter}
          verdict={list.verdict}
          hasFilter={list.hasFilter}
        />
      </View>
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
  // Tiêu đề mục "Đã xử lý" cách nhóm trên rộng hơn khoảng giữa các hàng
  handledHeader: { paddingTop: Spacing.md },
  footerSpinner: { paddingVertical: Spacing.lg },
})
