import { useAuthStore } from '@/stores/authStore'
import { useZoneStore } from '@/stores/zoneStore'
import { usePendingAlertTotal } from '@/hooks/shared/useAlerts'
import { useFarms } from '@/hooks/shared/useFarms'
import { useExpertPendingAlerts } from '@/hooks/domain-expert/useExpertDashboard'
import { useAwaitingApproval } from '@/hooks/farm-owner/useWorkOrders'
import { usePendingDeletionCount } from '@/hooks/admin/useAccountRequests'

// Cảnh báo đếm mọi trang trại, các mục khác theo trang trại đang chọn
export function useMenuBadges(): Record<string, number> {
  const role = useAuthStore(state => state.user?.role)
  const isExpert = role === 'DOMAIN_EXPERT'
  const isOwner = role === 'FARM_OWNER'
  const isAdmin = role === 'ADMIN'
  const pendingAlertCount = usePendingAlertTotal() ?? 0
  const { data: expertAlerts } = useExpertPendingAlerts(undefined, undefined, isExpert)
  // yêu cầu xoá tài khoản chờ Admin xử lý
  const pendingDeletion = usePendingDeletionCount(isAdmin)
  const storedFarmId = useZoneStore(state => state.scopeFarmId)
  const { data: farms } = useFarms()
  // Trang trại đã xoá hoặc mất quyền thì về tất cả, tránh hỏi lại bị 403
  const scopeFarmId = farms?.find(farm => farm._id === storedFarmId)?._id ?? ''
  const { data: awaitingApproval } = useAwaitingApproval(scopeFarmId, '', isOwner && farms !== undefined)

  return {
    '/alerts': pendingAlertCount,
    '/work-orders': awaitingApproval?.total ?? 0,
    '/domain-expert/alert-verdicts': isExpert ? (expertAlerts?.total ?? 0) : 0,
    '/users': isAdmin ? pendingDeletion : 0,
  }
}
