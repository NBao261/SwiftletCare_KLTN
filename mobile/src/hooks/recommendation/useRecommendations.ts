import { useInfiniteQuery } from '@tanstack/react-query'
import { recommendationApi } from '@/services/api/recommendation.api'
import type { RecommendationStatus } from '@/types'

const PAGE_SIZE = 20

// Khuyến nghị của một farm hoặc một nhà, theo một trạng thái hoặc mọi trạng thái (status undefined), mới mở trước, tải thêm theo
// meta.total như các danh sách khác — không tải hết rồi lọc trên máy
export function useRecommendations(
  scope: { farmId?: string; houseId?: string },
  status: RecommendationStatus | undefined,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: ['recommendations', 'list', scope, status ?? 'all'],
    queryFn: ({ pageParam }) =>
      recommendationApi.list({ ...scope, status, page: pageParam, limit: PAGE_SIZE }).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: enabled && Boolean(scope.farmId || scope.houseId),
  })
}
