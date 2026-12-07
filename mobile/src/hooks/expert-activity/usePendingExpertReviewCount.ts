import { useQuery } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'

export interface PendingExpertReviewCount {
  // Thay đổi tham số của Farm Owner còn PENDING_REVIEW
  reviews: number
  // Gợi ý hệ số Farm Owner đã gửi còn PROPOSED
  proposals: number
  total: number
}

// Số mục của Farm Owner còn chờ chuyên gia, tách theo loại (số cam trên hai tab của màn Hoạt động chuyên gia) — chỉ cần meta.total
// nên mỗi loại tải 1 dòng
// Đếm của một farm, dùng chung cho hook một farm và hook nhiều farm (cùng key nên dùng lại cache)
export async function fetchPendingExpertReviewCount(farmId: string): Promise<PendingExpertReviewCount> {
  const [reviews, proposals] = await Promise.all([
    expertActivityApi.listReviews({ farmId, status: 'PENDING_REVIEW', limit: 1 }),
    expertActivityApi.listProposals({ farmId, status: 'PROPOSED', limit: 1 }),
  ])
  const reviewCount = reviews.data.meta?.total ?? 0
  const proposalCount = proposals.data.meta?.total ?? 0
  return { reviews: reviewCount, proposals: proposalCount, total: reviewCount + proposalCount }
}

export function usePendingExpertReviewCount(farmId: string) {
  return useQuery({
    queryKey: ['expert-activity', 'pending-count', farmId],
    queryFn: () => fetchPendingExpertReviewCount(farmId),
    enabled: Boolean(farmId),
  })
}
