import { useQueries } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import type { Alert } from '@/types'
import { sortAlerts } from '@/utils/alertList.utils'

// Mỗi farm tải tối đa ngần này cảnh báo chờ kết luận; còn nữa thì xem ở tab Cảnh báo
const PAGE_SIZE = 50

// Cảnh báo suy luận chờ chuyên gia kết luận ở các farm (EXPERT-FR-003), nguồn đếm "Chờ kết luận" của usePendingWork: mỗi farm một lần
// gọi; gộp lại rồi xếp như tab Cảnh báo (mức nặng trước, rồi mới nhất trước), tổng là tổng meta.total của các farm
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
