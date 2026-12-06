import { useQuery } from '@tanstack/react-query'
import { recommendationApi } from '@/services/api/recommendation.api'

// Một khuyến nghị theo id (GET /recommendations/{id}) — màn Khuyến nghị mở thẳng khuyến nghị được chạm ở tab Việc & cảnh báo của nhà;
// không truyền id thì không tải
export function useRecommendation(recommendationId: string | undefined) {
  return useQuery({
    queryKey: ['recommendations', 'detail', recommendationId],
    queryFn: () => recommendationApi.get(recommendationId ?? '').then(response => response.data.data),
    enabled: Boolean(recommendationId),
    retry: false,
  })
}
