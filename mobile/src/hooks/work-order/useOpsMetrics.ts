import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { workOrderApi } from '@/services/api/workOrder.api'
import { getOpsMetricsRange } from '@/utils/opsMetrics.utils'

// MTTA, MTTR và bảo trì đúng hạn của farm hoặc một nhà trong 30 ngày gần nhất (GET /work-orders/metrics, OPS-FR-009).
// Khoảng lấy một lần lúc mở màn như web, để khoá query không đổi mỗi lần vẽ lại; thao tác trên phiếu tải lại qua khoá 'work-orders'
export function useOpsMetrics(farmId: string | undefined, houseId: string | undefined, enabled: boolean) {
  const [range] = useState(() => getOpsMetricsRange(Date.now()))
  return useQuery({
    queryKey: ['work-orders', 'metrics', farmId, houseId ?? 'all-houses', range],
    queryFn: () => workOrderApi.metrics({ farmId: farmId ?? '', houseId, ...range }).then(response => response.data.data),
    enabled: enabled && Boolean(farmId),
  })
}
