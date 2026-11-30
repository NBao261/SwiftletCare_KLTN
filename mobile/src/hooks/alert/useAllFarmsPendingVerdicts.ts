import { useQueries } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import type { Alert } from '@/types'
import { sortAlerts } from '@/utils/alertList.utils'

// Mỗi farm tải tối đa ngần này cảnh báo, cùng giới hạn của useFarmPendingVerdicts
const PAGE_SIZE = 50

// Cảnh báo suy luận chờ chuyên gia kết luận ở mọi farm (chip "Tất cả trang trại" ở Trang chủ chuyên gia): mỗi farm một lần gọi, cùng
// khoá cache với useFarmPendingVerdicts; gộp lại rồi xếp như tab Cảnh báo, tổng là tổng meta.total của các farm
export function useAllFarmsPendingVerdicts(farmIds: string[], enabled: boolean) {
  const queries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['alerts', 'expert-pending-verdict', farmId],
      queryFn: () =>
        alertApi.list({ farmId, verdict: 'pending', limit: String(PAGE_SIZE) }).then(response => ({
          alerts: sortAlerts(response.data.data),
          total: response.data.meta?.total ?? response.data.data.length,
        })),
      enabled,
    })),
  })
  const isLoading = queries.some(query => query.isLoading)
  const isError = queries.some(query => query.isError)
  const alerts: Alert[] = []
  let total = 0
  for (const query of queries) {
    alerts.push(...(query.data?.alerts ?? []))
    total += query.data?.total ?? 0
  }
  return {
    data: isLoading || isError ? undefined : { alerts: sortAlerts(alerts), total },
    isLoading,
    isError,
    refetch: () => Promise.all(queries.map(query => query.refetch())),
  }
}
