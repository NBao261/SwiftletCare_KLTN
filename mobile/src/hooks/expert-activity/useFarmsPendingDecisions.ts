import { useQueries } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { MAX_PAGE_LIMIT, fetchAllPages } from '@/utils/pagination.utils'

// Mục duyệt còn chờ quyết: thay đổi đã áp chờ chuyên gia xem, và đề xuất chưa áp
const PENDING_REVIEW_STATUSES = ['PENDING_REVIEW', 'PROPOSED'] as const

const byNewest = <Item extends { created_at: string }>(first: Item, second: Item) => second.created_at.localeCompare(first.created_at)

// Thay đổi của chủ trại chờ duyệt, đề xuất sửa thông số chờ quyết và gợi ý hệ số chờ duyệt của một hoặc mọi farm (chip "Tất cả
// trang trại" ở Trang chủ chuyên gia, đếm theo nhà ở tab Trang trại): mỗi farm tải đủ mọi trang theo meta.total, gộp chung một
// danh sách mới nhất trước. Khoá bắt đầu bằng 'expert-activity' nên quyết định xong (useExpertDecisionRefresh) tải lại luôn
export function useFarmsPendingDecisions(farmIds: string[], enabled: boolean) {
  const reviewQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'reviews', farmId, 'pending', 'combined'],
      // Thay đổi chờ duyệt và đề xuất sửa thông số chờ quyết (OPS-FR-010), như hàng việc chờ của backend đếm chung
      queryFn: () =>
        Promise.all(
          PENDING_REVIEW_STATUSES.map(status =>
            fetchAllPages(page =>
              expertActivityApi
                .listReviews({ farmId, page, limit: MAX_PAGE_LIMIT, status })
                .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
            ),
          ),
        ).then(lists => lists.flat()),
      enabled,
    })),
  })
  const proposalQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'proposals', farmId, 'PROPOSED', 'combined'],
      queryFn: () =>
        fetchAllPages(page =>
          expertActivityApi
            .listProposals({ farmId, page, limit: MAX_PAGE_LIMIT, status: 'PROPOSED' })
            .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
        ),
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
