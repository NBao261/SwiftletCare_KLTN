import { useAllFarmsPendingVerdicts } from '@/hooks/alert/useAllFarmsPendingVerdicts'
import { useFarms } from '@/hooks/farm/useFarms'
import { useUnreadNotificationCount } from '@/hooks/notification/useUnreadNotificationCount'
import { useAlertStore } from '@/stores/alertStore'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

export interface BellCounts {
  // Thông báo chưa đọc
  notificationCount: number
  // Cảnh báo chưa xác nhận (ACTIVE) với chủ trại, kỹ thuật viên; cảnh báo chờ kết luận ở mọi farm với chuyên gia
  alertCount: number
  // Số trên chuông
  total: number
}

// Số của chuông: tổng thông báo chưa đọc và cảnh báo còn chờ người xem. Chủ trại, kỹ thuật viên: cảnh báo chưa xác nhận lấy từ
// alertStore (useSyncAlertBadge); chuyên gia: tổng cảnh báo chờ kết luận của mọi farm (cùng cache với Trang chủ chuyên gia)
export function useBellCounts(): BellCounts {
  const user = useAuthStore(state => state.user)
  const { data: notificationCount = 0 } = useUnreadNotificationCount()
  const unacknowledgedCount = useAlertStore(state => state.unreadCount)
  const isExpert = canPerform(user, 'viewExpertQueue')
  const farmsQuery = useFarms()
  const verdictsQuery = useAllFarmsPendingVerdicts(farmsQuery.data?.data.map(farm => farm._id) ?? [], isExpert)
  const alertCount = isExpert
    ? (verdictsQuery.data?.total ?? 0)
    : canPerform(user, 'acknowledgeAlert')
      ? unacknowledgedCount
      : 0

  return { notificationCount, alertCount, total: notificationCount + alertCount }
}
