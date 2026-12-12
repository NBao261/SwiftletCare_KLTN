import { useExpertActivityOfFarms } from '@/hooks/expert-activity/useExpertActivityOfFarms'
import { useParameterReviewsOfFarms } from '@/hooks/expert-activity/useParameterReviewsOfFarms'
import { useProposalsOfFarms } from '@/hooks/expert-activity/useProposalsOfFarms'
import { type ActivityTab, countValues, getProposalFilterOf, type ValueCounts } from '@/utils/expertActivity.utils'

interface ExpertActivityCountsOptions {
  farmIds: string[]
  houseId?: string
  tab: ActivityTab
  isExpertView: boolean
  isInHouse: (zoneId?: string | null, houseId?: string | null) => boolean
}

// Số mục ghi bên phải mỗi lựa chọn của hai bảng chọn (user, 05/12/2026), theo trang trại · nhà đang lọc; null là đang tải hoặc lỗi,
// chưa có số. typeCounts: quyết định theo loại (cùng query với danh sách khi chưa lọc loại nên không tải thêm). statusCounts: mục theo
// trạng thái của tab Tham số, hoặc theo lựa chọn lọc (Chờ quyết định · Đã áp dụng · Đã từ chối) của tab Đề xuất, sau lọc nhà
export function useExpertActivityCounts({ farmIds, houseId, tab, isExpertView, isInHouse }: ExpertActivityCountsOptions) {
  const allTypesQuery = useExpertActivityOfFarms(farmIds, !isExpertView && tab === 'decisions', undefined, houseId)
  const allReviewsQuery = useParameterReviewsOfFarms(farmIds, tab === 'reviews', 'CHANGE')
  const allParameterProposalsQuery = useParameterReviewsOfFarms(farmIds, tab === 'proposals', 'PROPOSAL')
  const allCoefficientProposalsQuery = useProposalsOfFarms(farmIds, tab === 'proposals', undefined)

  const typeCounts: ValueCounts | null =
    !isExpertView && !allTypesQuery.isLoading && !allTypesQuery.isError
      ? countValues(allTypesQuery.entries.map(entry => entry.action))
      : null

  let statusCounts: ValueCounts | null = null
  if (tab === 'reviews' && !allReviewsQuery.isLoading && !allReviewsQuery.isError) {
    statusCounts = countValues(
      allReviewsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id)).map(review => review.status),
    )
  } else if (
    tab === 'proposals' &&
    !allParameterProposalsQuery.isLoading &&
    !allParameterProposalsQuery.isError &&
    !allCoefficientProposalsQuery.isLoading &&
    !allCoefficientProposalsQuery.isError
  ) {
    const statuses = [
      ...allParameterProposalsQuery.reviews.filter(review => isInHouse(review.zone_id, review.house_id)).map(item => item.status),
      ...allCoefficientProposalsQuery.proposals.filter(proposal => isInHouse(proposal.zone_id)).map(item => item.status),
    ]
    // Đếm theo lựa chọn lọc; gợi ý bị thay thế chỉ tính vào "Tất cả"
    const counts = countValues(statuses.flatMap(status => getProposalFilterOf(status) ?? []))
    statusCounts = { byValue: counts.byValue, total: statuses.length }
  }

  return { typeCounts, statusCounts }
}
