import { useMutation } from '@tanstack/react-query'
import { useExpertDecisionRefresh } from '@/hooks/expert-activity/useExpertDecisionRefresh'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Chuyên gia duyệt gợi ý hệ số chủ trại đã gửi (EXPERT-FR-011): hệ số mới áp cho Zone
export function useApproveProposal() {
  const refresh = useExpertDecisionRefresh()
  return useMutation({
    mutationFn: (proposalId: string) => expertActivityApi.approveProposal(proposalId).then(response => response.data.data),
    // Thành công hoặc 409 (mục đã có người xử lý) đều đọc lại để danh sách khớp server
    onSettled: refresh,
  })
}
