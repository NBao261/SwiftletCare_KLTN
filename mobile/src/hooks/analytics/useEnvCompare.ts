import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'
import type { AnalyticsRange } from '@/types'

// Số đo trung bình của các tầng đang so sánh trong cùng khoảng; cần ít nhất 2 tầng mới có gì để so
export function useEnvCompare(zoneIds: string[], range: AnalyticsRange, enabled: boolean) {
  return useQuery({
    queryKey: ['analytics', 'env-compare', zoneIds, range],
    queryFn: () => analyticsApi.getEnvCompare(zoneIds, range).then(response => response.data.data),
    enabled: enabled && zoneIds.length > 1,
    placeholderData: keepPreviousData,
  })
}
