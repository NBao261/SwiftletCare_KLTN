import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'

// Rà soát đóng cắt một ngày giờ Việt Nam của Zone (ANALYTICS-FR-019, BR-48), tính lại từ nhật ký relay mỗi lần đọc
export function useSwitchingReview(zoneId: string, date: string) {
  return useQuery({
    queryKey: ['analytics', 'switching-review', zoneId, date],
    queryFn: () => analyticsApi.getSwitchingReview(zoneId, date).then(response => response.data.data),
    enabled: Boolean(zoneId && date),
  })
}
