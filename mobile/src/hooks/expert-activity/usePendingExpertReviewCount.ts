import { useQuery } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Số mục của Farm Owner còn chờ chuyên gia, như số trên hai tab của trang Duyệt & đề xuất trên web: thay đổi PENDING_REVIEW (reviews)
// và gợi ý PROPOSED (proposals), cộng lại ở total. Chỉ cần meta.total nên mỗi loại tải 1 dòng
export function usePendingExpertReviewCount(farmId: string) {
  return useQuery({
    queryKey: ['expert-activity', 'pending-count', farmId],
    queryFn: async () => {
      const [reviews, proposals] = await Promise.all([
        expertActivityApi.listReviews({ farmId, status: 'PENDING_REVIEW', limit: 1 }),
        expertActivityApi.listProposals({ farmId, status: 'PROPOSED', limit: 1 }),
      ])
      const reviewCount = reviews.data.meta?.total ?? 0
      const proposalCount = proposals.data.meta?.total ?? 0
      return { reviews: reviewCount, proposals: proposalCount, total: reviewCount + proposalCount }
    },
    enabled: Boolean(farmId),
  })
}
