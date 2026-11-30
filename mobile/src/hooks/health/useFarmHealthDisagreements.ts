import { useQuery } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'

// Ngày lệch của mọi nhà trong farm (GET /health-reports/disagreements?farmId), mới nhất trước; hàng việc chờ chỉ trả 5 ngày đầu nên
// Trang chủ chuyên gia tải đủ danh sách ở đây
export function useFarmHealthDisagreements(farmId: string, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ['health-disagreements', 'farm', farmId, from, to],
    queryFn: () =>
      healthReportApi
        .listFarmDisagreements(farmId, from, to)
        .then(response => [...response.data.data.days].sort((left, right) => right.date.localeCompare(left.date))),
    enabled: enabled && Boolean(farmId),
  })
}
