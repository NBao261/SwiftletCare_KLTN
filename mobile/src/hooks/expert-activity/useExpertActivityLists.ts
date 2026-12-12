import { useExpertActivityOfFarms } from '@/hooks/expert-activity/useExpertActivityOfFarms'
import { useParameterReviewsOfFarms } from '@/hooks/expert-activity/useParameterReviewsOfFarms'
import { useProposalsOfFarms } from '@/hooks/expert-activity/useProposalsOfFarms'
import {
  type ActivityTab,
  getCoefficientProposalStatus,
  getFarmLoadErrors,
  getParameterProposalStatus,
  mergeProposalItems,
  type ProposalFilter,
  type ReviewStatusFilter,
} from '@/utils/expertActivity.utils'

interface ExpertActivityListsOptions {
  farmIds: string[]
  houseId?: string
  tab: ActivityTab
  isExpertView: boolean
  actionType: string | null
  reviewStatus: ReviewStatusFilter
  proposalFilter: ProposalFilter
  isInHouse: (zoneId?: string | null, houseId?: string | null) => boolean
}

// Danh sách của tab đang mở trên màn Hoạt động chuyên gia (chủ trại), theo trang trại · nhà · bộ lọc đang chọn. decisionTotal: số
// quyết định cho dòng tổng số (cùng query với ExpertDecisionList nên không tải thêm); undefined là đang tải hoặc lỗi. Tab Tham số là
// thay đổi của chủ trại (kind=CHANGE); tab Đề xuất gộp đề xuất sửa thông số (kind=PROPOSAL) với gợi ý hệ số, như web. Mục duyệt và gợi
// ý lọc nhà trên danh sách đã tải đủ, vì API của chúng không nhận houseId
export function useExpertActivityLists(options: ExpertActivityListsOptions) {
  const { farmIds, houseId, tab, isExpertView, actionType, reviewStatus, proposalFilter, isInHouse } = options
  const decisionsQuery = useExpertActivityOfFarms(farmIds, !isExpertView && tab === 'decisions', actionType ?? undefined, houseId)
  const reviewsQuery = useParameterReviewsOfFarms(
    farmIds,
    tab === 'reviews',
    'CHANGE',
    reviewStatus === 'ALL' ? undefined : reviewStatus,
  )
  const parameterProposalsQuery = useParameterReviewsOfFarms(
    farmIds,
    tab === 'proposals',
    'PROPOSAL',
    getParameterProposalStatus(proposalFilter),
  )
  const coefficientProposalsQuery = useProposalsOfFarms(
    farmIds,
    tab === 'proposals',
    getCoefficientProposalStatus(proposalFilter),
  )
  const proposalErrors = getFarmLoadErrors([parameterProposalsQuery.isError, coefficientProposalsQuery.isError])

  const hasFailedFarm =
    tab === 'reviews'
      ? reviewsQuery.hasFailedFarm
      : tab === 'proposals'
        ? parameterProposalsQuery.hasFailedFarm || coefficientProposalsQuery.hasFailedFarm || proposalErrors.hasFailedFarm
        : decisionsQuery.hasFailedFarm
  return {
    // Một phần farm của tab đang mở tải lỗi: danh sách chưa đủ, màn ghi một dòng báo
    hasFailedFarm: !isExpertView && hasFailedFarm,
    decisionTotal: decisionsQuery.isLoading || decisionsQuery.isError ? undefined : decisionsQuery.entries.length,
    reviews: {
      items: reviewsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id)),
      isLoading: reviewsQuery.isLoading,
      isError: reviewsQuery.isError,
      refetch: reviewsQuery.refetch,
    },
    proposals: {
      items: mergeProposalItems(
        parameterProposalsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id)),
        coefficientProposalsQuery.proposals.filter(proposal => isInHouse(proposal.zone_id)),
      ),
      isLoading: parameterProposalsQuery.isLoading || coefficientProposalsQuery.isLoading,
      // Cả hai loại đều lỗi mới báo lỗi cả tab; một loại lỗi thì hiện loại kia kèm dòng báo thiếu
      isError: proposalErrors.isError,
      refetch: () => Promise.all([parameterProposalsQuery.refetch(), coefficientProposalsQuery.refetch()]),
    },
  }
}
