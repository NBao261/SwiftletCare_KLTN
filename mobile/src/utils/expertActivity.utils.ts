import type { ChangeReviewStatus, CoefficientProposal, ParameterReview, ParameterReviewStatus, ProposalStatus } from '@/types'

// Ba tab của màn Hoạt động chuyên gia (chủ trại): quyết định, thay đổi tham số, đề xuất (như trang Duyệt & đề xuất của web)
export type ActivityTab = 'decisions' | 'reviews' | 'proposals'
export type ReviewStatusFilter = ChangeReviewStatus | 'ALL'
// Một bộ lọc cho cả đề xuất sửa thông số (OPS-FR-010) và gợi ý hệ số (EXPERT-FR-011), như web
export type ProposalFilter = 'PENDING' | 'APPLIED' | 'REJECTED' | 'ALL'

// Lọc trạng thái tab Tham số (thay đổi của chủ trại, kind=CHANGE), cùng chữ và thứ tự với web; mặc định "Chờ duyệt"
export const REVIEW_STATUS_OPTIONS: { id: ReviewStatusFilter; label: string }[] = [
  { id: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { id: 'ACCEPTED', label: 'Đã giữ' },
  { id: 'REVERTED', label: 'Đã hoàn tác' },
  { id: 'ADJUSTED', label: 'Chuyên gia đã chỉnh' },
  { id: 'ALL', label: 'Tất cả' },
]
// Lọc trạng thái tab Đề xuất, như web; mặc định "Chờ quyết định"
export const PROPOSAL_STATUS_OPTIONS: { id: ProposalFilter; label: string }[] = [
  { id: 'PENDING', label: 'Chờ quyết định' },
  { id: 'APPLIED', label: 'Đã áp dụng' },
  { id: 'REJECTED', label: 'Đã từ chối' },
  { id: 'ALL', label: 'Tất cả' },
]

// Trạng thái gửi API của từng lựa chọn: đề xuất sửa thông số dùng trạng thái của mục duyệt, gợi ý hệ số trạng thái của gợi ý
const PARAMETER_PROPOSAL_STATUS: Record<Exclude<ProposalFilter, 'ALL'>, ParameterReviewStatus> = {
  PENDING: 'PROPOSED',
  APPLIED: 'ACCEPTED',
  REJECTED: 'REJECTED',
}
const COEFFICIENT_PROPOSAL_STATUS: Record<Exclude<ProposalFilter, 'ALL'>, ProposalStatus> = {
  PENDING: 'PROPOSED',
  APPLIED: 'APPROVED',
  REJECTED: 'REJECTED',
}
export function getParameterProposalStatus(filter: ProposalFilter): ParameterReviewStatus | undefined {
  return filter === 'ALL' ? undefined : PARAMETER_PROPOSAL_STATUS[filter]
}
export function getCoefficientProposalStatus(filter: ProposalFilter): ProposalStatus | undefined {
  return filter === 'ALL' ? undefined : COEFFICIENT_PROPOSAL_STATUS[filter]
}

// Lựa chọn lọc chứa một trạng thái của đề xuất; trạng thái chỉ thấy ở "Tất cả" (gợi ý bị thay thế) thì null
export function getProposalFilterOf(status: ParameterReviewStatus | ProposalStatus): Exclude<ProposalFilter, 'ALL'> | null {
  if (status === 'PROPOSED') return 'PENDING'
  if (status === 'ACCEPTED' || status === 'APPROVED') return 'APPLIED'
  if (status === 'REJECTED') return 'REJECTED'
  return null
}

// Một dòng của tab Đề xuất: đề xuất sửa thông số hoặc gợi ý hệ số
export type ProposalItem =
  | { kind: 'parameter'; id: string; time: string; review: ParameterReview }
  | { kind: 'coefficient'; id: string; time: string; proposal: CoefficientProposal }

// Gộp hai loại đề xuất, mới nhất trước
export function mergeProposalItems(reviews: ParameterReview[], proposals: CoefficientProposal[]): ProposalItem[] {
  const items: ProposalItem[] = [
    ...reviews.map(review => ({ kind: 'parameter' as const, id: review._id, time: review.updated_at, review })),
    ...proposals.map(proposal => ({ kind: 'coefficient' as const, id: proposal._id, time: proposal.created_at, proposal })),
  ]
  return items.sort((first, second) => second.time.localeCompare(first.time))
}

// ?tab=reviews|proposals mở thẳng tab đó; giá trị khác là tab Quyết định
export function resolveActivityTab(tabParam?: string): ActivityTab {
  if (tabParam === 'reviews' || tabParam === 'proposals') return tabParam
  return 'decisions'
}

// Số lần xuất hiện của từng giá trị và tổng số, một lượt qua danh sách
export interface ValueCounts {
  byValue: Map<string, number>
  total: number
}
export function countValues(values: string[]): ValueCounts {
  const byValue = new Map<string, number>()
  for (const value of values) byValue.set(value, (byValue.get(value) ?? 0) + 1)
  return { byValue, total: values.length }
}

// Mục có thuộc nhà đang lọc không: nhà của mục, hoặc nhà của khu vực của mục; không lọc nhà thì mọi mục đều thuộc
export function isInHouseScope(
  targetHouseId: string | undefined,
  itemHouseId: string | null | undefined,
  zoneHouseId: string | undefined,
): boolean {
  if (!targetHouseId) return true
  return (itemHouseId ?? zoneHouseId) === targetHouseId
}

// Lỗi khi tải nhiều farm cùng lúc: isError chỉ khi mọi farm đều lỗi (không có gì để hiện); hasFailedFarm khi một phần farm lỗi — màn
// vẫn hiện dữ liệu đã tải được, kèm một dòng báo (review PR, 07/12/2026)
export function getFarmLoadErrors(errorFlags: boolean[]): { isError: boolean; hasFailedFarm: boolean } {
  const failedCount = errorFlags.filter(Boolean).length
  return {
    isError: failedCount > 0 && failedCount === errorFlags.length,
    hasFailedFarm: failedCount > 0 && failedCount < errorFlags.length,
  }
}
