import { useQuery } from '@tanstack/react-query'
import { harvestApi } from '@/services/api/harvest.api'

// Một chu kỳ thu theo id (GET /harvests/cycles/{id}): màn Thu hoạch mở từ lời nhắc kết luận mùa vụ chỉ có id chu kỳ, cần nhà của nó
export function useHarvestCycle(cycleId: string | undefined) {
  return useQuery({
    queryKey: ['harvest-cycles', 'detail', cycleId],
    queryFn: () => harvestApi.getCycle(cycleId ?? '').then(response => response.data.data),
    enabled: Boolean(cycleId),
  })
}
