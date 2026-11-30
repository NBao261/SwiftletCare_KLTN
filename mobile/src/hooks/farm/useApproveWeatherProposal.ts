import { useMutation, useQueryClient } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'

export interface ApproveWeatherProposalInput {
  houseId: string
  proposedAt: string
}

// Chuyên gia duyệt đề xuất luật thời tiết của chủ trại (BR-22 nhóm B): luật đề xuất thành luật đang chạy, đề xuất bị bỏ. Thành công
// hoặc 409 (đề xuất đã đổi, đã xử lý) đều đọc lại luật của nhà và hàng việc
export function useApproveWeatherProposal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ houseId, proposedAt }: ApproveWeatherProposalInput) =>
      farmApi.approveWeatherProposal(houseId, proposedAt).then(response => response.data.data),
    onSettled: (_data, _error, { houseId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['weather-rules', houseId] }),
        queryClient.invalidateQueries({ queryKey: ['expert-activity'] }),
      ]),
  })
}
