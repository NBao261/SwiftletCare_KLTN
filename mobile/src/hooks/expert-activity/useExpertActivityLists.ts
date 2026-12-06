import { useExpertActivityOfFarms } from '@/hooks/expert-activity/useExpertActivityOfFarms'
import { useParameterReviewsOfFarms } from '@/hooks/expert-activity/useParameterReviewsOfFarms'
import { useProposalsOfFarms } from '@/hooks/expert-activity/useProposalsOfFarms'
import type { ActivityTab, ProposalStatusFilter, ReviewStatusFilter } from '@/utils/expertActivity.utils'

interface ExpertActivityListsOptions {
  farmIds: string[]
  houseId?: string
  tab: ActivityTab
  isExpertView: boolean
  actionType: string | null
  reviewStatus: ReviewStatusFilter
  proposalStatus: ProposalStatusFilter
  isInHouse: (zoneId?: string | null, houseId?: string | null) => boolean
}

// Danh sách của tab đang mở trên màn Hoạt động chuyên gia (chủ trại), theo trang trại · nhà · bộ lọc đang chọn. decisionTotal: số
// quyết định cho dòng tổng số (cùng query với ExpertDecisionList nên không tải thêm); undefined là đang tải hoặc lỗi. Thay đổi tham
// số và gợi ý hệ số lọc nhà trên danh sách đã tải đủ, vì API của chúng không nhận houseId
export function useExpertActivityLists(options: ExpertActivityListsOptions) {
  const { farmIds, houseId, tab, isExpertView, actionType, reviewStatus, proposalStatus, isInHouse } = options
  const decisionsQuery = useExpertActivityOfFarms(farmIds, !isExpertView && tab === 'decisions', actionType ?? undefined, houseId)
  const reviewsQuery = useParameterReviewsOfFarms(farmIds, tab === 'reviews', reviewStatus === 'ALL' ? undefined : reviewStatus)
  const proposalsQuery = useProposalsOfFarms(farmIds, tab === 'proposals', proposalStatus === 'ALL' ? undefined : proposalStatus)

  const activeQuery = tab === 'reviews' ? reviewsQuery : tab === 'proposals' ? proposalsQuery : decisionsQuery
  return {
    // Một phần farm của tab đang mở tải lỗi: danh sách chưa đủ, màn ghi một dòng báo
    hasFailedFarm: !isExpertView && activeQuery.hasFailedFarm,
    decisionTotal: decisionsQuery.isLoading || decisionsQuery.isError ? undefined : decisionsQuery.entries.length,
    reviews: {
      items: reviewsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id)),
      isLoading: reviewsQuery.isLoading,
      isError: reviewsQuery.isError,
      refetch: reviewsQuery.refetch,
    },
    proposals: {
      items: proposalsQuery.proposals.filter(proposal => isInHouse(proposal.zone_id)),
      isLoading: proposalsQuery.isLoading,
      isError: proposalsQuery.isError,
      refetch: proposalsQuery.refetch,
    },
  }
}
