import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  AlarmIcon,
  BellIcon,
  CalendarCheckIcon,
  ChartLineIcon,
  ClipboardTextIcon,
  CpuIcon,
  GavelIcon,
  PlantIcon,
  WrenchIcon,
  type Icon,
} from 'phosphor-react-native'
import { ActionPill } from '@/components/common/ActionPill'
import { MaintenanceDueCard } from '@/components/home/MaintenanceDueCard'
import { RecommendationTasksCard } from '@/components/home/RecommendationTasksCard'
import { WorkOrderTasksCard } from '@/components/home/WorkOrderTasksCard'
import { BellListRow } from '@/components/notification/BellListRow'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Radius, Spacing } from '@/constants/theme'
import { useDeleteNotification } from '@/hooks/notification/useDeleteNotification'
import { useNotifications } from '@/hooks/notification/useNotifications'
import { useOpenNotification } from '@/hooks/notification/useOpenNotification'
import { usePendingNotificationState } from '@/hooks/notification/usePendingNotificationState'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import type { InAppNotification } from '@/types'
import { formatTimeThenDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getNotificationGroup, isAlertNotification, type NotificationGroup } from '@/utils/notification.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'
import { flattenUniquePages } from '@/utils/pagination.utils'
import { canPerform } from '@/utils/permission.utils'

const SKELETON_ROW_COUNT = 4
const SKELETON_ROW_HEIGHT = 72

// Mỗi nhóm thông báo một icon nét riêng để phân biệt bằng mắt: nhắc việc, cần duyệt, quyết định của chuyên gia, báo cáo, đánh giá ngày,
// phiếu công việc, thiết bị, mùa vụ, còn lại
const GROUP_ICONS: Record<NotificationGroup, Icon> = {
  reminder: AlarmIcon,
  review: ClipboardTextIcon,
  expertDecision: GavelIcon,
  report: ChartLineIcon,
  healthDay: CalendarCheckIcon,
  workOrder: WrenchIcon,
  device: CpuIcon,
  harvest: PlantIcon,
  other: BellIcon,
}

// Mục "Thông báo" của chuông (EXPERT-FR-007): mọi thông báo trừ thông báo về cảnh báo (nằm ở mục Cảnh báo), mới nhất trước, tải thêm khi
// cuộn. Các dòng chung một khung trắng: icon, tiêu đề, giờ - ngày, chấm đỏ là chưa đọc; chạm mở trang chi tiết (nút cuối trang mở thẳng
// việc của thông báo); vuốt trái hiện nút xoá (DELETE /notifications; thông báo chưa đọc được đánh dấu đã đọc trước). Thông báo trỏ tới
// việc còn chờ có nút "Cần xử lý ›", việc đã xong ghi "Đã xử lý"; đầu danh sách là khối "Việc cần theo dõi" (user, 01/12/2026).
// Thứ tự vẫn mới nhất trước vì danh sách tải theo trang
export function NotificationInboxList() {
  const palette = usePalette()
  // Màn chuông không có thanh tab: chừa vùng an toàn dưới đáy máy
  const insets = useSafeAreaInsets()
  const query = useNotifications()
  const openNotification = useOpenNotification()
  const getWorkState = usePendingNotificationState()
  const user = useAuthStore(state => state.user)
  // Kỹ thuật viên: không có chấm đỏ, thông báo đã đọc mờ đi, nút "Cần xử lý" dưới phần chữ (user, 04/12/2026); vai trò khác
  // giữ chấm đỏ và nút bên phải
  const fadesReadRows = canPerform(user, 'viewTechnicianWork')
  const toast = useToastMessage()
  // Bỏ mục trùng _id: thông báo mới qua socket đẩy dòng cuối trang 1 sang trang 2 trong lúc đang tải
  const notifications = flattenUniquePages(query.data?.pages).filter(notification => !isAlertNotification(notification))
  const showToast = toast.show
  const deleteMutation = useDeleteNotification()
  const deleteOne = deleteMutation.mutate
  // Vuốt trái › xoá: dòng biến mất ngay; lỗi thì dòng trở lại và báo ngắn
  const deleteNotification = useCallback(
    (notification: InAppNotification) =>
      deleteOne(notification, {
        onSuccess: () => showToast(t('Đã xoá thông báo')),
        onError: () => showToast(t('Chưa xoá được, thử lại')),
      }),
    [deleteOne, showToast],
  )
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query
  const isEmptyPage = !query.isLoading && notifications.length === 0
  const [isRefreshing, setRefreshing] = useState(false)

  // Kéo xuống: tải lại danh sách từ trang đầu, vòng quay như các màn khác
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await query.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  // Trang đã tải chỉ toàn thông báo về cảnh báo (đã lọc đi) thì tải tiếp trang sau thay vì báo trống
  useEffect(() => {
    if (isEmptyPage && hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [isEmptyPage, hasNextPage, isFetchingNextPage, fetchNextPage])

  if (query.isLoading) {
    return (
      <View style={styles.content} accessibilityLabel={t('Đang tải')}>
        {Array.from({ length: SKELETON_ROW_COUNT }, (_, index) => (
          <Skeleton key={index} width="100%" height={SKELETON_ROW_HEIGHT} radius={Radius.md} delayMs={index * 75} />
        ))}
      </View>
    )
  }
  if (query.isError) {
    return (
      <View style={styles.content}>
        <EmptyState message={t('Không tải được thông báo')} actionLabel={t('Thử lại')} onAction={() => query.refetch()} />
      </View>
    )
  }
  return (
    <View style={styles.screen}>
      <FlatList
        data={notifications}
        keyExtractor={notification => notification._id}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={palette.textSecondary} colors={[palette.text]} />
        }
        contentContainerStyle={[styles.listContent, { paddingBottom: Spacing.lg + insets.bottom }]}
        ListEmptyComponent={hasNextPage ? <ActivityIndicator color={palette.text} /> : <EmptyState message={t('Bạn đã xem hết thông báo')} />}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={isFetchingNextPage && notifications.length > 0 ? <ActivityIndicator color={palette.text} /> : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            {/* Việc gửi về cần theo dõi (user, 01/12/2026): phiếu công việc đang mở, bảo trì đến hạn, khuyến nghị chờ — cùng thẻ ở
                Trang chủ, nên chuông thấy đủ việc dù backend không gửi thông báo riêng cho từng việc */}
            <Text variant="body" weight="semiBold">
              {t('Việc cần theo dõi')}
            </Text>
            <WorkOrderTasksCard />
            <MaintenanceDueCard />
            {canPerform(user, 'viewRecommendations') && <RecommendationTasksCard />}
            <Text variant="body" weight="semiBold" style={styles.listTitle}>
              {t('Thông báo')}
            </Text>
          </View>
        }
        renderItem={({ item: notification, index }) => {
          const title = translateNotificationText(notification.title)
          const workState = getWorkState(notification)
          return (
            <BellListRow
              icon={GROUP_ICONS[getNotificationGroup(notification)]}
              title={title}
              time={formatTimeThenDate(notification.created_at)}
              isFirst={index === 0}
              isLast={index === notifications.length - 1}
              isUnread={!notification.read_at}
              readMarker={fadesReadRows ? 'faded' : 'dot'}
              isTrailingBelow={fadesReadRows}
              onPress={() => openNotification(notification)}
              onDelete={() => deleteNotification(notification)}
              trailing={
                workState === 'pending' ? (
                  <ActionPill label={t('Cần xử lý')} tone="pending" onPress={() => openNotification(notification)} />
                ) : workState === 'done' ? (
                  <Text variant="small" color={palette.textSecondary}>
                    {t('Đã xử lý')}
                  </Text>
                ) : undefined
              }
              accessibilityLabel={[
                title,
                notification.read_at ? null : t('Chưa đọc'),
                workState === 'pending' ? t('Cần xử lý') : workState === 'done' ? t('Đã xử lý') : null,
              ]
                .filter(Boolean)
                .join(', ')}
            />
          )
        }}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.sm },
  // Các dòng liền nhau trong một khung trắng chung, không có khoảng giữa
  listContent: { padding: Spacing.lg },
  header: { gap: Spacing.sm, marginBottom: Spacing.sm },
  listTitle: { marginTop: Spacing.sm },
  flex: { flex: 1 },
})
