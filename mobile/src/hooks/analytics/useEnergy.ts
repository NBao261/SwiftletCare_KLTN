import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'

// Điện năng ước tính theo tháng của một nhà (90 ngày gần nhất)
export function useEnergy(houseId: string | undefined) {
  return useQuery({
    queryKey: ['analytics', 'energy', houseId],
    queryFn: () => analyticsApi.getEnergy(houseId!).then(response => response.data.data),
    enabled: Boolean(houseId),
  })
}
