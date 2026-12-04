import { useInfiniteQuery } from '@tanstack/react-query'
import { recommendationRuleApi } from '@/services/api/recommendationRule.api'

const PAGE_SIZE = 20

// Luật khuyến nghị của farm, mới sửa trước, tải thêm theo meta (EXPERT-FR-016)
export function useRecommendationRules(farmId: string) {
  return useInfiniteQuery({
    queryKey: ['recommendation-rules', farmId],
    queryFn: ({ pageParam }) => recommendationRuleApi.list(farmId, pageParam, PAGE_SIZE).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: Boolean(farmId),
  })
}
