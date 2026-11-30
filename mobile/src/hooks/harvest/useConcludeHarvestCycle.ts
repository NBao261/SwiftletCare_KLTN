import { useMutation, useQueryClient } from '@tanstack/react-query'
import { harvestApi } from '@/services/api/harvest.api'

export interface ConcludeHarvestCycleInput {
  cycleId: string
  text: string
  recommendations: string
}

// Chuyên gia viết hoặc sửa kết luận mùa vụ (EXPERT-FR-020, PUT /harvests/cycles/{id}/conclusion); xong thì tải lại chu kỳ và hàng
// việc chờ chuyên gia (mùa đã có kết luận rời hàng việc)
export function useConcludeHarvestCycle() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ cycleId, text, recommendations }: ConcludeHarvestCycleInput) =>
      harvestApi.concludeCycle(cycleId, text, recommendations).then(response => response.data.data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['harvest-cycles'] })
      void queryClient.invalidateQueries({ queryKey: ['expert-activity'] })
    },
  })
}
