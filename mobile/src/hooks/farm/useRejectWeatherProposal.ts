import { useMutation, useQueryClient } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'

export interface RejectWeatherProposalInput {
  houseId: string
  proposedAt: string
  note: string
}

// Chuyên gia từ chối đề xuất luật thời tiết, lý do bắt buộc (BR-22 nhóm B): luật đang chạy giữ nguyên, chủ trại được báo
export function useRejectWeatherProposal() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ houseId, proposedAt, note }: RejectWeatherProposalInput) =>
      farmApi.rejectWeatherProposal(houseId, proposedAt, note).then(response => response.data.data),
    onSettled: (_data, _error, { houseId }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['weather-rules', houseId] }),
        queryClient.invalidateQueries({ queryKey: ['expert-activity'] }),
      ]),
  })
}
