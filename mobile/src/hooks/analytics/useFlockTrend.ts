import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'

// 90 ngày để đủ vài tháng trọn, cùng mốc với web
export const FLOCK_TREND_DAYS = 90

// Quy mô đàn của một nhà theo tuần và theo tháng (ANALYTICS-FR-002)
export function useFlockTrend(houseId: string) {
  return useQuery({
    queryKey: ['analytics', 'flock-trend', houseId, FLOCK_TREND_DAYS],
    queryFn: () => analyticsApi.getBirdCountTrends(houseId, FLOCK_TREND_DAYS).then(response => response.data.data),
    enabled: Boolean(houseId),
  })
}
