import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useMarkNotificationRead } from '@/hooks/shared/useNotifications'
import { shellDict } from '@/constants/shell.i18n'
import { farmApi } from '@/apis/shared/farms.api'
import { notificationScope, notificationTarget } from '@/constants/notificationTargets'
import { useAuthStore } from '@/stores/authStore'
import { useToastStore } from '@/stores/toastStore'
import { useZoneStore } from '@/stores/zoneStore'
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
  const queryClient = useQueryClient()
  const setScopePath = useZoneStore(state => state.setScopePath)

  // Đặt khung lọc về farm, nhà của thông báo; không tra được tên farm thì giữ khung lọc cũ
  async function showPlaceOf(notification: AppNotification): Promise<void> {
    const scope = notificationScope(notification, role)
    if (!scope) return
    try {
      const farms = await queryClient.ensureQueryData({ queryKey: ['farms'], queryFn: () => farmApi.list().then(response => response.data.data) })
      const farm = farms.find(item => item._id === scope.farmId)
      if (farm) setScopePath(farm._id, farm.name, scope.houseId, '')
    } catch {
      // trang đích mở theo khung lọc hiện tại
    }
  }

  return notification => {
    if (!notification.read_at) {
      markRead.mutate(notification._id, { onError: error => push(apiErrorMessage(error, t('notif.markFailed')), 'error') })
    }
    const target = notificationTarget(notification, role)
    if (!target) return
    onNavigate?.()
    // Khung lọc đặt xong mới chuyển trang, kẻo trang đích đọc nhầm khung lọc cũ
    void showPlaceOf(notification).then(() => navigate(target.path, { state: fromTab ? { ...target.state, fromNotifications: fromTab } : target.state }))
  }
}
