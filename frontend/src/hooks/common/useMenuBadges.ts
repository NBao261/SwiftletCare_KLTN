import { useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/authStore'
import { useZoneStore } from '@/stores/zoneStore'
import { usePendingAlertTotal } from '@/hooks/shared/useAlerts'
import { useFarms } from '@/hooks/shared/useFarms'
import { useExpertPendingAlerts } from '@/hooks/domain-expert/useExpertDashboard'
import { useAwaitingApproval } from '@/hooks/farm-owner/useWorkOrders'
import { usePendingDeletionCount } from '@/hooks/admin/useAccountRequests'
import { useReplacementRequests } from '@/hooks/admin/useReplacementRequests'
import { useInstallationPlansByStatus } from '@/hooks/shared/useInstallationPlans'
import { expertService } from '@/services/expert.service'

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
  // kế hoạch lắp đặt chờ cấp máy, và kế hoạch đang lắp có dòng chờ máy thay; yêu cầu máy thay chưa cấp; làm mới 2 phút một lần như các badge khác
  const badgeQuery = { enabled: isAdmin, refetchInterval: 120_000 }
  const { plans: openPlans } = useInstallationPlansByStatus(['SUBMITTED', 'ALLOCATED', 'INSTALLING'], badgeQuery)
  const plansNeedingStock = openPlans.filter(plan => plan.status === 'SUBMITTED' || plan.devices.some(line => line.state === 'REPLACEMENT_REQUESTED')).length
  const { total: openReplacements } = useReplacementRequests({ status: 'OPEN', limit: 1 }, badgeQuery)
  const storedFarmId = useZoneStore(state => state.scopeFarmId)
  const { data: farms } = useFarms()
  // Trang trại đã xoá hoặc mất quyền thì về tất cả, tránh hỏi lại bị 403
  const scopeFarmId = farms?.find(farm => farm._id === storedFarmId)?._id ?? ''
  const { data: awaitingApproval } = useAwaitingApproval(scopeFarmId, '', isOwner && farms !== undefined)

  // trang trại chưa có chuyên gia thì chủ nhà yến kết luận thay, đếm cảnh báo chờ kết luận của các trang trại đó
  const farmsWithoutExpert = useMemo(
    () => (isOwner ? (farms ?? []).filter(farm => farm.has_active_expert === false && (!scopeFarmId || farm._id === scopeFarmId)).map(farm => farm._id) : []),
    [isOwner, farms, scopeFarmId],
  )
  const ownerVerdictCount = useQueries({
    queries: farmsWithoutExpert.map(farmId => ({
      queryKey: ['expert', 'pending-alerts', farmId, undefined],
      queryFn: () => expertService.getInferredAlerts({ farmId, verdict: 'pending', limit: 1 }),
      // Cùng khoá và nhịp với useExpertPendingAlerts: badge làm mới 2 phút một lần, không cần sát từng giây
      staleTime: 60_000,
      refetchInterval: 120_000,
    })),
    combine: results => results.reduce((sum, result) => sum + (result.data?.total ?? 0), 0),
  })

  return {
    '/alerts': pendingAlertCount,
    '/work-orders': awaitingApproval?.total ?? 0,
    '/domain-expert/alert-verdicts': isExpert ? (expertAlerts?.total ?? 0) : ownerVerdictCount,
    '/users': isAdmin ? pendingDeletion : 0,
    '/account-requests': isAdmin ? pendingDeletion : 0,
    '/system/installation-plans': plansNeedingStock,
    '/system/replacement-requests': openReplacements,
    // mục Thiết bị gộp các tab của nó: số trên mục là tổng số trên các tab
    '/devices': plansNeedingStock + openReplacements,
  }
}
