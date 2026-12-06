import { getScopeKey, useActiveAlertsOfScopes } from '@/hooks/alert/useActiveAlertsOfScopes'
import { useHousePendingVerdicts } from '@/hooks/alert/useHousePendingVerdicts'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useDueMaintenance } from '@/hooks/maintenance/useDueMaintenance'
import { useScopedRecommendations } from '@/hooks/recommendation/useScopedRecommendations'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

// Mọi việc của chủ trại ở một nhà (tab "Việc & cảnh báo" của màn nhà, user 05/12/2026): cảnh báo đang hiệu lực, cảnh báo suy luận chờ
// kiểm chứng (farm chưa có chuyên gia, BR-22), khuyến nghị chờ quyết định, phiếu công việc đang mở, bảo trì đến hạn, ngày chờ chấm,
// lần thu nháp của kỹ thuật viên chờ xác nhận. Màn nhà đọc tổng để ghi số trên tab, khối trong tab đọc từng phần — cùng query nên
// không tải hai lần. Phần chưa tải được thì total là undefined
export function useHouseWorkSummary(houseId: string, farmId: string) {
  const user = useAuthStore(state => state.user)
  const hasExpert = useFarmHasExpert(farmId)
  const canSetVerdict = canPerform(user, 'setAlertVerdict', { farmHasExpert: hasExpert })
  const canRate = canPerform(user, 'rateHealthDay')
  const canConfirmHarvest = canPerform(user, 'confirmHarvest')

  const alertsQuery = useActiveAlertsOfScopes([{ houseId }])
  const houseAlerts = alertsQuery.byScopeKey.get(getScopeKey({ houseId }))
  const verdictsQuery = useHousePendingVerdicts(houseId, canSetVerdict)
  const recommendationsQuery = useScopedRecommendations({ houseId }, 'OPEN')
  const recommendations = recommendationsQuery.data?.pages.flatMap(page => page.data) ?? []
  const workOrdersQuery = useWorkOrders({ houseId, open: 'true' })
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []
  const maintenanceQuery = useDueMaintenance(true, { houseId })
  const pendingDaysQuery = usePendingHealthDays(canRate)
  const pendingDays = pendingDaysQuery.data.filter(day => day.house_id === houseId)
  const zonesQuery = useHouseZones(houseId)
  const harvestsQuery = useFarmHarvests(canConfirmHarvest ? farmId : '')
  const zoneIds = new Set((zonesQuery.data ?? []).map(zone => zone._id))
  const draftHarvests = (harvestsQuery.data?.data ?? []).filter(batch => batch.status === 'DRAFT' && zoneIds.has(batch.zone_id))

  const totals = {
    alerts: houseAlerts?.total,
    verdicts: canSetVerdict ? verdictsQuery.data?.total : 0,
    recommendations: recommendationsQuery.data
      ? (recommendationsQuery.data.pages[0]?.meta?.total ?? recommendations.length)
      : undefined,
    workOrders: workOrdersQuery.data ? (workOrdersQuery.data.pages[0]?.meta?.total ?? workOrders.length) : undefined,
    maintenance: maintenanceQuery.data?.length,
    pendingDays: canRate ? (pendingDaysQuery.isLoading || pendingDaysQuery.isError ? undefined : pendingDays.length) : 0,
    draftHarvests: canConfirmHarvest ? (harvestsQuery.data && zonesQuery.data ? draftHarvests.length : undefined) : 0,
  }
  // Cảnh báo suy luận chờ kết luận mà còn ACTIVE nằm trong cả hai khối cảnh báo: chỉ tính một lần trên tab (review PR, 07/12/2026)
  const activePendingVerdicts =
    canSetVerdict && houseAlerts ? (verdictsQuery.data?.alerts.filter(alert => alert.status === 'ACTIVE').length ?? 0) : 0
  // Số trên tab: cộng các phần đã tải được, trừ phần trùng (không dưới 0 khi hai query lệch nhau lúc đang tải lại)
  const workCount = Math.max(
    0,
    Object.values(totals).reduce<number>((sum, total) => sum + (total ?? 0), 0) - activePendingVerdicts,
  )

  return {
    canSetVerdict,
    canRate,
    canConfirmHarvest,
    alertsQuery,
    houseAlerts,
    verdictsQuery,
    recommendationsQuery,
    recommendations,
    workOrdersQuery,
    workOrders,
    maintenanceQuery,
    pendingDaysQuery,
    pendingDays,
    draftHarvests,
    isHarvestLoading: harvestsQuery.isLoading || zonesQuery.isLoading,
    isHarvestError: harvestsQuery.isError || zonesQuery.isError,
    totals,
    workCount,
  }
}
