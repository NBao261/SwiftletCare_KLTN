import { useMutation } from '@tanstack/react-query'
import { useExpertDecisionRefresh } from '@/hooks/expert-activity/useExpertDecisionRefresh'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Áp đề xuất sửa thông số từ hiện trường (OPS-FR-010): giá trị đi qua đúng hàm sửa của nhóm, người đề xuất được báo
export function useApplyReviewProposal() {
  const refresh = useExpertDecisionRefresh()
  return useMutation({
    mutationFn: ({ reviewId, values }: { reviewId: string; values?: Record<string, number> }) =>
      expertActivityApi.applyReviewProposal(reviewId, values).then(response => response.data.data),
    // Thành công hoặc 409 (đề xuất đã có người quyết) đều đọc lại để danh sách khớp server
    onSettled: refresh,
  })
}
