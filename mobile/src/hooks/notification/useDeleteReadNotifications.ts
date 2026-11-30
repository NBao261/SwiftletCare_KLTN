import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateNotificationQueries } from '@/config/queryClient'
import { notificationApi } from '@/services/api/notification.api'
import { NOTIFICATION_LIST_KEY, type NotificationPages, removeFromPages } from '@/utils/notification.utils'

// Xoá mọi thông báo đã đọc (DELETE /notifications/read, nút bánh răng của chuông): các dòng đã đọc biến mất ngay, thông báo chưa đọc
// giữ nguyên nên số chưa đọc không đổi; lỗi thì trả lại; trả về số đã xoá thật
export function useDeleteReadNotifications() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => notificationApi.deleteAllRead().then(response => response.data.data.deleted),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATION_LIST_KEY })
      const previousPages = queryClient.getQueryData<NotificationPages>(NOTIFICATION_LIST_KEY)
      queryClient.setQueryData(NOTIFICATION_LIST_KEY, removeFromPages(previousPages, item => Boolean(item.read_at)))
      return { previousPages }
    },
    onError: (_error, _variables, context) => {
      if (context?.previousPages) queryClient.setQueryData(NOTIFICATION_LIST_KEY, context.previousPages)
    },
    onSettled: () => {
      void invalidateNotificationQueries(queryClient)
    },
  })
}
