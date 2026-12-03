import { useQuery } from '@tanstack/react-query'
import { recommendationApi } from '@/services/api/recommendation.api'
import type { RecommendationStatus } from '@/types'

// Số khuyến nghị của một farm hoặc nhà theo trạng thái, ví dụ số chờ quyết định trên tab đầu (như web) — chỉ đọc meta.total
export function useRecommendationCount(
  scope: { farmId?: string; houseId?: string },
  status: RecommendationStatus,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['recommendations', 'count', scope, status],
    queryFn: () => recommendationApi.list({ ...scope, status, limit: 1 }).then(response => response.data.meta?.total ?? 0),
    enabled: enabled && Boolean(scope.farmId || scope.houseId),
  })
}
