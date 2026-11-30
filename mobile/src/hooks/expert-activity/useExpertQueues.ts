import { useQueries } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'
import type { ExpertQueueGroup } from '@/types'

// Việc chờ chuyên gia của nhiều farm cùng lúc (chip "Tất cả trang trại" ở Trang chủ chuyên gia): mỗi farm một lần gọi
// GET /expert-activity/queue, cùng khoá cache với useExpertQueue nên đổi qua lại giữa một farm và tất cả không tải lại
export function useExpertQueues(farmIds: string[], enabled: boolean) {
  const queries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'queue', farmId],
      queryFn: () => expertActivityApi.getQueue(farmId).then(response => response.data.data),
      enabled,
    })),
  })
  const groupsByFarmId = new Map<string, ExpertQueueGroup[]>()
  queries.forEach((query, index) => {
    if (query.data) groupsByFarmId.set(farmIds[index], query.data.groups)
  })
  return {
    groupsByFarmId,
    isLoading: queries.some(query => query.isLoading),
    isError: queries.some(query => query.isError),
    refetch: () => Promise.all(queries.map(query => query.refetch())),
  }
}
