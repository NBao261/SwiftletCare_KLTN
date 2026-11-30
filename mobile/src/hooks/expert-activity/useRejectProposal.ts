import { useMutation } from '@tanstack/react-query'
import { useExpertDecisionRefresh } from '@/hooks/expert-activity/useExpertDecisionRefresh'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Chuyên gia từ chối gợi ý hệ số, ghi chú bắt buộc (EXPERT-FR-011)
export function useRejectProposal() {
  const refresh = useExpertDecisionRefresh()
  return useMutation({
    mutationFn: ({ proposalId, note }: { proposalId: string; note: string }) =>
      expertActivityApi.rejectProposal(proposalId, note).then(response => response.data.data),
    // Thành công hoặc 409 (mục đã có người xử lý) đều đọc lại để danh sách khớp server
    onSettled: refresh,
  })
}
