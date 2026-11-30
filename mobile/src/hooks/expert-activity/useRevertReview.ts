import { useMutation } from '@tanstack/react-query'
import { useExpertDecisionRefresh } from '@/hooks/expert-activity/useExpertDecisionRefresh'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Chuyên gia hoàn nguyên thay đổi của chủ trại (EXPERT-FR-010): backend đặt lại giá trị gốc của nhóm và gửi lại thiết bị
export function useRevertReview() {
  const refresh = useExpertDecisionRefresh()
  return useMutation({
    mutationFn: (reviewId: string) => expertActivityApi.revertReview(reviewId).then(response => response.data.data),
    // Thành công hoặc 409 (mục đã có người xử lý) đều đọc lại để danh sách khớp server
    onSettled: refresh,
  })
}
