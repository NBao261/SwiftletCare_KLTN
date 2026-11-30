import { useQuery } from '@tanstack/react-query'
import { notificationApi } from '@/services/api/notification.api'
import { isAlertNotification, NOTIFICATION_UNREAD_KEY } from '@/utils/notification.utils'
import { MAX_PAGE_LIMIT, fetchAllPages } from '@/utils/pagination.utils'

// Số thông báo chưa đọc của mục Thông báo: thông báo về cảnh báo nằm ở mục Cảnh báo nên không tính. meta.unreadCount của backend gồm mọi
// loại, nên tải đủ các trang chưa đọc theo meta.total rồi đếm; socket và thao tác đọc cập nhật thẳng số này
export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: NOTIFICATION_UNREAD_KEY,
    queryFn: () =>
      fetchAllPages(page =>
        notificationApi
          .list({ unread: 'true', limit: String(MAX_PAGE_LIMIT), page: String(page) })
          .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
      ).then(notifications => notifications.filter(notification => !isAlertNotification(notification)).length),
  })
}
