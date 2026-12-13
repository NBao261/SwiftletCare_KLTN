import { queryOptions, useQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'

// Khoá và cách tải dùng chung cho hook và cho lần kéo để tải lại hôm nay (tải trước khoảng mới rồi mới chuyển sang)
export function relayLogHourlyQuery(zoneId: string, from: string, to: string) {
  return queryOptions({
    queryKey: ['analytics', 'relay-log-hourly', zoneId, from, to],
    queryFn: () => analyticsApi.getRelayLogHourly(zoneId, from, to).then(response => response.data.data),
    enabled: Boolean(zoneId),
  })
}

// Số lần đóng cắt mỗi giờ của từng relay trong một khoảng, kèm hạn mức mỗi ngày (ANALYTICS-FR-018, BR-48)
export function useRelayLogHourly(zoneId: string, from: string, to: string) {
  return useQuery(relayLogHourlyQuery(zoneId, from, to))
}
