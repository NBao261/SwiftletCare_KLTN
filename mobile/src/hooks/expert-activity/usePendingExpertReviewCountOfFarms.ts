import { useQueries } from '@tanstack/react-query'
import { fetchPendingExpertReviewCount, type PendingExpertReviewCount } from '@/hooks/expert-activity/usePendingExpertReviewCount'
import { getFarmLoadErrors } from '@/utils/expertActivity.utils'

// Số mục của chủ trại còn chờ chuyên gia, cộng nhiều farm (số cam trên hai tab duyệt khi xem "Tất cả trang trại"); cùng key với hook
// một farm. Farm tải lỗi chưa có số nên tổng thiếu phần đó: hasFailedFarm (hoặc isError khi mọi farm lỗi) để màn báo
export function usePendingExpertReviewCountOfFarms(farmIds: string[], enabled: boolean) {
  return useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'pending-count', farmId],
      queryFn: () => fetchPendingExpertReviewCount(farmId),
      enabled,
    })),
    combine: (results): PendingExpertReviewCount & { isError: boolean; hasFailedFarm: boolean } => {
      const counts = results.map(result => result.data ?? { reviews: 0, proposals: 0, total: 0 })
      const reviews = counts.reduce((sum, count) => sum + count.reviews, 0)
      const proposals = counts.reduce((sum, count) => sum + count.proposals, 0)
      return { reviews, proposals, total: reviews + proposals, ...getFarmLoadErrors(results.map(result => result.isError)) }
    },
  })
}
