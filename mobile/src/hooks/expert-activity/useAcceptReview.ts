import { useMutation } from '@tanstack/react-query'
import { useExpertDecisionRefresh } from '@/hooks/expert-activity/useExpertDecisionRefresh'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Chuyên gia chấp nhận thay đổi của chủ trại (EXPERT-FR-010): giá trị mới giữ nguyên, chủ trại được báo
export function useAcceptReview() {
  const refresh = useExpertDecisionRefresh()
  return useMutation({
    mutationFn: (reviewId: string) => expertActivityApi.acceptReview(reviewId).then(response => response.data.data),
    // Thành công hoặc 409 (mục đã có người xử lý) đều đọc lại để danh sách khớp server
    onSettled: refresh,
  })
}
