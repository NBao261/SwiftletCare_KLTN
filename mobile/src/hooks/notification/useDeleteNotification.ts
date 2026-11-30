import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateNotificationQueries } from '@/config/queryClient'
import { notificationApi } from '@/services/api/notification.api'
import type { InAppNotification } from '@/types'
import {
  isAlertNotification,
  NOTIFICATION_LIST_KEY,
  NOTIFICATION_UNREAD_KEY,
  type NotificationPages,
  removeFromPages,
} from '@/utils/notification.utils'

// Xoá một thông báo (vuốt trái ở chuông): backend chỉ xoá thông báo đã đọc, nên thông báo chưa đọc được đánh dấu đã đọc trước rồi mới
// xoá. Dòng biến mất ngay (số chưa đọc giảm nếu dòng chưa đọc), lỗi thì trả lại; xong tải lại hộp thông báo
export function useDeleteNotification() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (notification: InAppNotification) => {
      if (!notification.read_at) await notificationApi.markRead(notification._id)
      return notificationApi.deleteRead([notification._id]).then(response => response.data.data)
    },
    onMutate: async notification => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_LIST_KEY })
      const previousPages = queryClient.getQueryData<NotificationPages>(NOTIFICATION_LIST_KEY)
      const previousUnread = queryClient.getQueryData<number>(NOTIFICATION_UNREAD_KEY)
      queryClient.setQueryData(NOTIFICATION_LIST_KEY, removeFromPages(previousPages, item => item._id === notification._id))
      // Thông báo về cảnh báo không tính vào số của mục Thông báo
      if (!notification.read_at && !isAlertNotification(notification)) {
        queryClient.setQueryData<number>(NOTIFICATION_UNREAD_KEY, count => (count === undefined ? count : Math.max(0, count - 1)))
      }
      return { previousPages, previousUnread }
    },
    onError: (_error, _notification, context) => {
      if (context?.previousPages) queryClient.setQueryData(NOTIFICATION_LIST_KEY, context.previousPages)
      if (context?.previousUnread !== undefined) queryClient.setQueryData(NOTIFICATION_UNREAD_KEY, context.previousUnread)
    },
    onSettled: () => {
      void invalidateNotificationQueries(queryClient)
    },
  })
}
