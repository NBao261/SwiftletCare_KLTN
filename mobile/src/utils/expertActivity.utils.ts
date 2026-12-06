import type { ChangeReviewStatus, ProposalStatus } from '@/types'

// Ba tab của màn Hoạt động chuyên gia (chủ trại): quyết định, thay đổi tham số, gợi ý hệ số
export type ActivityTab = 'decisions' | 'reviews' | 'proposals'
export type ReviewStatusFilter = ChangeReviewStatus | 'ALL'
export type ProposalStatusFilter = ProposalStatus | 'ALL'

// Lọc trạng thái hai tab duyệt, cùng chữ và thứ tự với trang Duyệt & đề xuất của web; mặc định "Chờ duyệt"
export const REVIEW_STATUS_OPTIONS: { id: ReviewStatusFilter; label: string }[] = [
  { id: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { id: 'ACCEPTED', label: 'Đã giữ' },
  { id: 'REVERTED', label: 'Đã hoàn tác' },
  { id: 'ADJUSTED', label: 'Chuyên gia đã chỉnh' },
  { id: 'ALL', label: 'Tất cả' },
]
export const PROPOSAL_STATUS_OPTIONS: { id: ProposalStatusFilter; label: string }[] = [
  { id: 'PROPOSED', label: 'Chờ duyệt' },
  { id: 'APPROVED', label: 'Đã duyệt và áp dụng' },
  { id: 'REJECTED', label: 'Đã từ chối' },
  { id: 'SUPERSEDED', label: 'Đã bị thay thế' },
  { id: 'ALL', label: 'Tất cả' },
]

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
