import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import { sortAlerts } from '@/utils/alertList.utils'

// Một lần tải tối đa ngần này cảnh báo chờ kết luận; còn nữa thì xem ở tab Cảnh báo (cùng giới hạn khối chờ phán quyết của chủ trại)
const PAGE_SIZE = 50

// Cảnh báo suy luận chờ chuyên gia kết luận ở một farm (EXPERT-FR-003), kèm yêu cầu kiểm tra tại chỗ của thợ (onsite_checks,
// EXPERT-FR-021); xếp như tab Cảnh báo: mức nặng trước, rồi mới nhất trước
export function useFarmPendingVerdicts(farmId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['alerts', 'expert-pending-verdict', farmId],
    queryFn: () =>
      alertApi.list({ farmId: farmId ?? '', verdict: 'pending', limit: String(PAGE_SIZE) }).then(response => ({
        alerts: sortAlerts(response.data.data),
        total: response.data.meta?.total ?? response.data.data.length,
      })),
    enabled: enabled && Boolean(farmId),
  })
}
