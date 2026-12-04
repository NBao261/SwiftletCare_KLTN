import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { useAuthStore } from '@/stores/authStore'
import type { CoefficientProposal, ParameterReview, ParameterReviewGroup } from '@/types'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Chỗ của một mục cài đặt: Zone (ngưỡng, hệ số, tham số phát hiện), nhà (mức giảm, lịch đếm, mức chỉ số) hoặc camera (vòng đếm)
export interface SectionTarget {
  zoneId?: string
  houseId?: string
  cameraId?: string
}

// Dòng "● n chờ duyệt" trên tiêu đề mục cài đặt (user, 01/12/2026): chuyên gia vào Cài đặt nhà là thấy ngay mục nào còn thay đổi của
// chủ trại chờ duyệt, mục hệ số có thêm gợi ý hệ số chờ duyệt. Đọc cùng cache với Trang chủ (useFarmsPendingDecisions) nên không gọi
// thêm API; role khác chuyên gia không có việc duyệt nên luôn undefined
export function useSectionPendingText(farmId: string | undefined) {
  const pending = useSectionPendingItems(farmId)
  return (group: ParameterReviewGroup, target: SectionTarget): string | undefined => {
    const { reviews, proposals } = pending(group, target)
    const parts = [
      reviews.length > 0 ? t('{count} thay đổi chờ duyệt', { count: reviews.length }) : null,
      proposals.length > 0 ? t('{count} gợi ý hệ số', { count: proposals.length }) : null,
    ].filter(Boolean)
    return parts.length > 0 ? parts.join(' · ') : undefined
  }
}

// Các mục chờ duyệt của một mục cài đặt (thay đổi của chủ trại theo nhóm và chỗ; mục hệ số có thêm gợi ý hệ số của Zone), để mở
// thẳng sheet duyệt ngay trong Cài đặt nhà. Role khác chuyên gia: rỗng
export function useSectionPendingItems(farmId: string | undefined) {
  const user = useAuthStore(state => state.user)
  const enabled = canPerform(user, 'viewExpertQueue') && Boolean(farmId)
  const decisions = useFarmsPendingDecisions(enabled && farmId ? [farmId] : [], enabled)

  return (group: ParameterReviewGroup, target: SectionTarget): { reviews: ParameterReview[]; proposals: CoefficientProposal[] } => {
    if (!enabled) return { reviews: [], proposals: [] }
    const reviews = decisions.reviews.filter(review => {
      if (review.group !== group) return false
      if (target.cameraId) return review.camera_node_id === target.cameraId || review.target_id === target.cameraId
      if (target.zoneId) return review.zone_id === target.zoneId
      return review.house_id === target.houseId
    })
    // Gợi ý hệ số của Zone chờ duyệt cũng là việc của mục hệ số
    const proposals =
      group === 'fuzzy' && target.zoneId ? decisions.proposals.filter(proposal => proposal.zone_id === target.zoneId) : []
    return { reviews, proposals }
  }
}
