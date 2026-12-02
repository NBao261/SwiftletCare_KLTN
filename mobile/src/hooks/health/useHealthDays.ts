import { useQuery } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'
import type { MyRatingState } from '@/types'

// Các ngày của một nhà hoặc mọi nhà của farm trong khoảng from…to (YYYY-MM-DD giờ Việt Nam, tối đa 31 ngày), mới nhất trước
// (ANALYTICS-FR-012); myRatingState lọc theo trạng thái chấm của chính người dùng
export function useHealthDays(
  scope: { houseId?: string; farmId?: string },
  from: string,
  to: string,
  myRatingState?: MyRatingState,
) {
  const params = scope.houseId ? { houseId: scope.houseId } : { farmId: scope.farmId }
  return useQuery({
    queryKey: ['health-days', 'list', params, from, to, myRatingState ?? 'all'],
    queryFn: () => healthReportApi.listDays({ ...params, from, to, myRatingState }).then(response => response.data.data),
    enabled: Boolean(scope.houseId || scope.farmId),
  })
}
