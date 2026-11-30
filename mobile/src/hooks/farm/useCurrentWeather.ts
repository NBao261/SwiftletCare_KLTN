import { useQuery } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'

// Trời ngoài nhà yến lúc này; backend lấy Open-Meteo mỗi giờ nên không cần tải lại dày hơn
const STALE_MS = 10 * 60 * 1000

export function useCurrentWeather(houseId: string | undefined) {
  return useQuery({
    queryKey: ['house-weather', houseId],
    queryFn: () => farmApi.getCurrentWeather(houseId!).then(response => response.data.data),
    enabled: Boolean(houseId),
    staleTime: STALE_MS,
  })
}
