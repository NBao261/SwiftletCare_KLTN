import { useInfiniteQuery } from '@tanstack/react-query'
import { recommendationApi } from '@/services/api/recommendation.api'
import type { RecommendationStatus } from '@/types'

const PAGE_SIZE = 20

// Phạm vi xem khuyến nghị: một nhà, hoặc mọi nhà được giao của một farm (kỹ thuật viên, backend lọc theo nhà được giao)
export type RecommendationScope = { houseId: string } | { farmId: string }

// Khuyến nghị theo nhà hoặc farm và một trạng thái, mới mở trước, tải thêm theo meta.total — danh sách của kỹ thuật viên
export function useScopedRecommendations(scope: RecommendationScope | null, status: RecommendationStatus) {
  return useInfiniteQuery({
    queryKey: ['recommendations', 'list', scope, status],
    queryFn: ({ pageParam }) =>
      recommendationApi.list({ ...scope, status, page: pageParam, limit: PAGE_SIZE }).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: scope !== null,
  })
}
