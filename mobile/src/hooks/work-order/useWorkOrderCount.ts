import { useQuery } from '@tanstack/react-query'
import { workOrderApi, type WorkOrderListParams } from '@/services/api/workOrder.api'

// Số phiếu khớp bộ lọc, ví dụ số phiếu chờ duyệt trên tab "Chờ duyệt" (như web) — chỉ đọc meta.total của một trang 1 dòng
export function useWorkOrderCount(filters: Omit<WorkOrderListParams, 'page' | 'limit'>, enabled: boolean) {
  return useQuery({
    queryKey: ['work-orders', 'count', filters],
    queryFn: () =>
      workOrderApi.list({ ...filters, limit: 1 }).then(response => response.data.meta?.total ?? response.data.data.length),
    enabled,
  })
}
