import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'

// Số lần đóng cắt mỗi giờ của từng relay trong một khoảng, kèm hạn mức mỗi ngày (ANALYTICS-FR-018, BR-48)
export function useRelayLogHourly(zoneId: string, from: string, to: string) {
  return useQuery({
    queryKey: ['analytics', 'relay-log-hourly', zoneId, from, to],
    queryFn: () => analyticsApi.getRelayLogHourly(zoneId, from, to).then(response => response.data.data),
    enabled: Boolean(zoneId),
  })
}
