import { useMutation } from '@tanstack/react-query'
import { useExpertDecisionRefresh } from '@/hooks/expert-activity/useExpertDecisionRefresh'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Bác đề xuất sửa thông số, lý do bắt buộc (OPS-FR-010): người đề xuất thấy lý do
export function useRejectReviewProposal() {
  const refresh = useExpertDecisionRefresh()
  return useMutation({
    mutationFn: ({ reviewId, note }: { reviewId: string; note: string }) =>
      expertActivityApi.rejectReviewProposal(reviewId, note).then(response => response.data.data),
    onSettled: refresh,
  })
}
