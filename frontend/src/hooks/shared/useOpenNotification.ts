import { useNavigate } from 'react-router-dom'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useMarkNotificationRead } from '@/hooks/shared/useNotifications'
import { shellDict } from '@/constants/shell.i18n'
import { notificationTarget } from '@/constants/notificationTargets'
import { useAuthStore } from '@/stores/authStore'
import { useToastStore } from '@/stores/toastStore'
import type { AppNotification } from '@/types'

export type NotificationTab = 'all' | 'unread'
// Gắn vào state của trang đích: AppShell hiện "← Quay lại Thông báo", về đúng tab đang xem
export interface FromNotificationsState { fromNotifications?: NotificationTab }

// Bấm một thông báo: đánh dấu đã đọc rồi mở trang liên quan; fromTab chỉ trang Thông báo truyền (mở từ chuông thì giữ nút quay lại của trang đích)
export function useOpenNotification(onNavigate?: () => void, fromTab?: NotificationTab): (notification: AppNotification) => void {
  const { t } = useTranslation(shellDict)
  const navigate = useNavigate()
  const role = useAuthStore(state => state.user?.role)
  const markRead = useMarkNotificationRead()
  const push = useToastStore(state => state.push)
  const apiErrorMessage = useApiErrorMessage()

  return notification => {
    if (!notification.read_at) {
      markRead.mutate(notification._id, { onError: error => push(apiErrorMessage(error, t('notif.markFailed')), 'error') })
    }
    const target = notificationTarget(notification, role)
    if (!target) return
    onNavigate?.()
    navigate(target.path, { state: fromTab ? { ...target.state, fromNotifications: fromTab } : target.state })
  }
}
