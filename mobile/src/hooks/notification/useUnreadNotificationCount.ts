import { useQuery } from '@tanstack/react-query'
import { notificationApi } from '@/services/api/notification.api'
import { isAlertNotification, NOTIFICATION_UNREAD_KEY } from '@/utils/notification.utils'

// Đếm trong tối đa ngần này thông báo chưa đọc mới nhất (api-spec Limit tối đa 100)
const UNREAD_SCAN_LIMIT = 100

// Số thông báo chưa đọc của mục Thông báo: thông báo về cảnh báo nằm ở mục Cảnh báo nên không tính (backend chỉ có tổng chưa đọc của mọi
// loại, nên đếm trên danh sách chưa đọc); socket và thao tác đọc cập nhật thẳng số này
export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: NOTIFICATION_UNREAD_KEY,
    queryFn: () =>
      notificationApi
        .list({ unread: 'true', limit: String(UNREAD_SCAN_LIMIT) })
        .then(response => response.data.data.filter(notification => !isAlertNotification(notification)).length),
  })
}
