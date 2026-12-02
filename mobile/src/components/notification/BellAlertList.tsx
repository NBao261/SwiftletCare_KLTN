import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { router, useIsFocused } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CaretRightIcon, CheckCircleIcon, WarningCircleIcon } from 'phosphor-react-native'
import { SeverityLabel } from '@/components/alert/SeverityLabel'
import { VerdictAlertRow } from '@/components/alert/VerdictAlertRow'
import { ActionPill } from '@/components/common/ActionPill'
import { BellListRow } from '@/components/notification/BellListRow'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { getRoleTabs } from '@/constants/roleTabs'
import { Radius, Spacing } from '@/constants/theme'
import { useAlertLocations } from '@/hooks/alert/useAlertLocations'
import { useAllFarmsPendingVerdicts } from '@/hooks/alert/useAllFarmsPendingVerdicts'
import { usePagedAlertList } from '@/hooks/alert/usePagedAlertList'
import { useRefetchInvalidatedAlertLists } from '@/hooks/alert/useRefetchInvalidatedAlertLists'
import { useFarms } from '@/hooks/farm/useFarms'
import { openAlertFromBell } from '@/hooks/notification/useOpenNotification'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useAuthStore } from '@/stores/authStore'
import type { Alert } from '@/types'
import { buildBellAlertRows, type BellAlertRow, type ServerAlertFilter } from '@/utils/alertList.utils'
import { formatTimeThenDate } from '@/utils/date.utils'
import { getAlertTypeLabel, getSeverityLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Cảnh báo đang hiệu lực của mọi farm: chưa xác nhận (ACTIVE) trước, đã xác nhận (ACKNOWLEDGED) sau — như tab Cảnh báo.
// Số trên chip "Cảnh báo" của chuông vẫn chỉ đếm phần chưa xác nhận
const BELL_ALERT_STATUSES: Alert['status'][] = ['ACTIVE', 'ACKNOWLEDGED']
const ALL_FARMS_FILTER: ServerAlertFilter = { farmId: null, zoneId: null, type: null, verdict: null }
const SKELETON_ROW_COUNT = 4
const SKELETON_ROW_HEIGHT = 88
const ROW_GAP = Spacing.sm
// Đồng hồ cho "4 giờ trước" trên hàng của chuyên gia
const CLOCK_INTERVAL_MS = 30 * 1000

// Mục "Cảnh báo" của chuông: cảnh báo chưa xác nhận ở trên, cảnh báo đã xác nhận (vẫn hiệu lực) dưới tiêu đề riêng — xác nhận
// xong cảnh báo không mất khỏi chuông mà chuyển xuống nhóm dưới. Mỗi nhóm mới nhất trước, phân trang ở server. Bấm một dòng là
// mở trang chi tiết. Cùng hàng tiêu đề "Chưa xác nhận", bên phải, có nút "Xem tất cả" chuyển sang tab Cảnh báo — đủ bộ lọc,
// mục Đã đóng — như bấm tab đó trên thanh tab, nên không kèm nút ‹ (tab chính; về chuông bằng icon chuông ở tiêu đề tab Cảnh
// báo); chỉ role có tab Cảnh báo mới thấy. Danh sách tự tải lại khi có cảnh báo mới, xác nhận hoặc phán quyết (invalidateAlertQueries) lúc màn đang hiện
// Chuyên gia (không xác nhận cảnh báo) thấy cảnh báo suy luận chờ mình kết luận ở mọi farm, mức nặng trước; mỗi dòng có nút "Kết luận"
// mở trang chi tiết (bằng chứng, hai nút kết luận). Chủ trại, kỹ thuật viên: dòng chưa xác nhận có nút "Xác nhận" mở trang chi tiết
export function BellAlertList() {
  const palette = usePalette()
  // Màn chuông không có thanh tab: chừa vùng an toàn dưới đáy máy
  const insets = useSafeAreaInsets()
  const isFocused = useIsFocused()
  const { locate } = useAlertLocations()
  const now = useNow(CLOCK_INTERVAL_MS)
  const user = useAuthStore(state => state.user)
  const hasAlertsTab = user ? getRoleTabs(user.role).some(tab => tab.name === 'alerts') : false
  const isExpert = canPerform(user, 'viewExpertQueue')
  const canAcknowledge = canPerform(user, 'acknowledgeAlert')
  const farmsQuery = useFarms()
  const farmIds = farmsQuery.data?.data.map(farm => farm._id) ?? []
  const verdictsQuery = useAllFarmsPendingVerdicts(farmIds, isExpert)
  const pagedList = usePagedAlertList({
    statuses: BELL_ALERT_STATUSES,
    filter: ALL_FARMS_FILTER,
    level: null,
    enabled: !isExpert,
    refetchInterval: false,
  })
  useRefetchInvalidatedAlertLists(isFocused)
  const pages = pagedList.data?.pages
  const verdictAlerts = verdictsQuery.data?.alerts
  const rows = useMemo<BellAlertRow[]>(() => {
    if (!isExpert) return buildBellAlertRows(pages?.flatMap(page => page.items) ?? [])
    const alerts = verdictAlerts ?? []
    return [
      { kind: 'header', key: 'header-pending', group: 'pending' },
      ...(alerts.length > 0
        ? alerts.map(alert => ({ kind: 'alert' as const, key: alert._id, alert }))
        : [{ kind: 'allClear' as const, key: 'all-clear' }]),
    ]
  }, [isExpert, pages, verdictAlerts])
  // Hàm cố định cho mọi hàng để AlertRow (memo) không vẽ lại khi danh sách vẽ lại
  const openAlert = useCallback((alert: Alert) => openAlertFromBell(alert._id), [])
  // Chuyên gia: nút "Bác bỏ" / "Xác nhận" vào chi tiết với sheet kết luận mở sẵn, như menu Cảnh báo
  const openVerdict = useCallback(
    (alert: Alert, result: 'CONFIRMED' | 'REJECTED') =>
      router.push({ pathname: '/alert/[alertId]', params: { alertId: alert._id, verdict: result } }),
    [],
  )
  const list = isExpert
    ? {
        isLoading: farmsQuery.isLoading || verdictsQuery.isLoading,
        isError: farmsQuery.isError || verdictsQuery.isError,
        refetch: verdictsQuery.refetch,
      }
    : pagedList

  const [isRefreshing, setRefreshing] = useState(false)
  // Kéo xuống: tải lại danh sách, vòng quay như các màn khác
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await list.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  if (list.isLoading) {
    return (
      <View style={[styles.content, styles.list]}>
        {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
          <Skeleton key={index} width="100%" height={SKELETON_ROW_HEIGHT} delayMs={index * 75} />
        ))}
      </View>
    )
  }
  if (list.isError) {
    return (
      <View style={styles.content}>
        <EmptyState message={t('Không tải được cảnh báo')} actionLabel={t('Thử lại')} onAction={() => list.refetch()} />
      </View>
    )
  }
  return (
    <FlatList
      data={rows}
      keyExtractor={row => row.key}
      renderItem={({ item, index }) => {
        if (item.kind === 'header') {
          return (
            <View style={[styles.header, item.group === 'acknowledged' && styles.laterHeader]}>
              <Text variant="body" weight="semiBold" accessibilityRole="header">
                {isExpert ? t('Chờ kiểm chứng') : item.group === 'pending' ? t('Chưa xác nhận') : t('Đã xác nhận')}
              </Text>
              {item.group === 'pending' && hasAlertsTab && (
                <Button
                  variant="link"
                  size="sm"
                  label={t('Xem tất cả')}
                  trailingIcon={CaretRightIcon}
                  accessibilityLabel={t('Mở tab Cảnh báo')}
                  onPress={() => router.navigate('/(tabs)/alerts')}
                  style={styles.viewAll}
                />
              )}
            </View>
          )
        }
        if (item.kind === 'allClear') {
          return (
            <View style={[styles.allClear, { backgroundColor: palette.surface }]}>
              <CheckCircleIcon size={32} color={palette.houseHealthy} weight="fill" />
              <Text variant="body" weight="semiBold" center>
                {isExpert ? t('Không có cảnh báo nào chờ bạn kết luận') : t('Tuyệt vời! Không có cảnh báo nào chờ xử lý')}
              </Text>
            </View>
          )
        }
        const location = locate(item.alert)
        const alert = item.alert
        // Chuyên gia: cùng hàng của menu Cảnh báo (user, 03/12/2026) — mức + loại, giờ; farm › nhà › tầng; 2 nút Bác bỏ / Xác nhận
        if (isExpert) {
          const placeText = [location.farmName, location.houseName, location.zoneName].filter(Boolean).join(' › ') || '_'
          return (
            <View style={styles.cardRow}>
              <VerdictAlertRow
                alert={alert}
                placeText={placeText}
                now={now}
                showsVerdict={false}
                onPress={openAlert}
                onVerdict={openVerdict}
              />
            </View>
          )
        }
        const typeLabel = getAlertTypeLabel(alert.type)
        const locationText = location.farmName ? `${location.farmName} › ${location.text}` : location.text
        const actionLabel = isExpert ? t('Kết luận') : canAcknowledge && alert.status === 'ACTIVE' ? t('Xác nhận') : undefined
        // Các dòng cảnh báo liền nhau thành một khung trắng chung: dòng đầu / cuối của mỗi nhóm bo góc
        return (
          <BellListRow
            icon={WarningCircleIcon}
            leading={<SeverityLabel severity={alert.severity} />}
            title={typeLabel}
            subtitle={locationText}
            time={formatTimeThenDate(alert.last_seen_at ?? alert.created_at)}
            isFirst={rows[index - 1]?.kind !== 'alert'}
            isLast={rows[index + 1]?.kind !== 'alert'}
            onPress={() => openAlert(alert)}
            trailing={
              actionLabel ? (
                <ActionPill
                  label={actionLabel}
                  onPress={() => openAlert(alert)}
                  accessibilityLabel={`${actionLabel}: ${typeLabel}`}
                />
              ) : undefined
            }
            accessibilityLabel={[getSeverityLabel(alert.severity), typeLabel, locationText].join(', ')}
          />
        )
      }}
      // Cuộn gần cuối thì tự tải trang kế, không có nút "Xem thêm" (user, 02/12/2026); đang tải thì vòng quay ở cuối
      ListFooterComponent={
        !isExpert && pagedList.isFetchingNextPage ? (
          <ActivityIndicator style={styles.footerSpinner} color={palette.textSecondary} />
        ) : isExpert && verdictsQuery.data && verdictsQuery.data.total > verdictsQuery.data.alerts.length ? (
          <Text variant="small" color={palette.textSecondary} center>
            {t('Đang hiện {shown}/{total}, phần còn lại xem ở tab Cảnh báo', {
              shown: verdictsQuery.data.alerts.length,
              total: verdictsQuery.data.total,
            })}
          </Text>
        ) : undefined
      }
      onEndReached={() => {
        if (!isExpert && pagedList.hasNextPage && !pagedList.isFetchingNextPage) pagedList.fetchNextPage()
      }}
      onEndReachedThreshold={0.5}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor={palette.textSecondary}
          colors={[palette.text]}
        />
      }
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
    />
  )
}

const styles = StyleSheet.create({
  footerSpinner: { paddingVertical: Spacing.lg },
  content: { padding: Spacing.lg },
  list: { gap: ROW_GAP },
  // Hàng của chuyên gia là thẻ riêng như menu Cảnh báo, cách nhau một khoảng
  cardRow: { marginBottom: ROW_GAP },
  allClear: { alignItems: 'center', gap: Spacing.sm, borderRadius: Radius.lg, padding: Spacing.xl },
  // Tiêu đề nhóm: cách nhóm trên rộng hơn khoảng giữa các dòng
  // Tiêu đề nhóm một hàng: chữ bên trái, nút "Xem tất cả" (nếu có) bên phải
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  // Tiêu đề nhóm dưới cách nhóm trên rộng hơn khoảng giữa các dòng
  laterHeader: { paddingTop: Spacing.lg },
  // Nút "Xem tất cả ›" giữ đủ rộng, không bị tiêu đề ép co
  viewAll: { flexShrink: 0 },
})
