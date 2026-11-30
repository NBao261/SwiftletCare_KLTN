import { useQueries } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'
import type { CoefficientProposal, ParameterReview } from '@/types'

// Mỗi farm tải một trang lớn nhất API cho phép (tối đa 100, api-spec Limit); thay đổi, gợi ý còn chờ của một farm hiếm khi nhiều hơn
const LIST_LIMIT = 100

const byNewest = <Item extends { created_at: string }>(first: Item, second: Item) => second.created_at.localeCompare(first.created_at)

// Thay đổi của chủ trại chờ duyệt và gợi ý hệ số chờ duyệt của mọi farm (chip "Tất cả trang trại" ở Trang chủ chuyên gia): mỗi farm
// một lần gọi, gộp chung một danh sách mới nhất trước. Khoá bắt đầu bằng 'expert-activity' nên quyết định xong (useExpertDecisionRefresh)
// tải lại luôn
export function useFarmsPendingDecisions(farmIds: string[], enabled: boolean) {
  const reviewQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'reviews', farmId, 'PENDING_REVIEW', 'combined'],
      queryFn: () =>
        expertActivityApi.listReviews({ farmId, page: 1, limit: LIST_LIMIT, status: 'PENDING_REVIEW' }).then(response => response.data.data),
      enabled,
    })),
  })
  const proposalQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'proposals', farmId, 'PROPOSED', 'combined'],
      queryFn: () =>
        expertActivityApi.listProposals({ farmId, page: 1, limit: LIST_LIMIT, status: 'PROPOSED' }).then(response => response.data.data),
      enabled,
    })),
  })
  const reviews: ParameterReview[] = reviewQueries.flatMap(query => query.data ?? []).sort(byNewest)
  const proposals: CoefficientProposal[] = proposalQueries.flatMap(query => query.data ?? []).sort(byNewest)
  return {
    reviews,
    proposals,
    isReviewsLoading: reviewQueries.some(query => query.isLoading),
    isReviewsError: reviewQueries.some(query => query.isError),
    isProposalsLoading: proposalQueries.some(query => query.isLoading),
    isProposalsError: proposalQueries.some(query => query.isError),
    refetchReviews: () => Promise.all(reviewQueries.map(query => query.refetch())),
    refetchProposals: () => Promise.all(proposalQueries.map(query => query.refetch())),
  }
}
