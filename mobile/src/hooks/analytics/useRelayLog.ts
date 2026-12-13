import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query'
import { analyticsApi } from '@/services/api/analytics.api'

const PAGE_SIZE = 30

// Khoá và cách tải dùng chung cho hook và cho lần kéo để tải lại hôm nay (tải trước khoảng mới rồi mới chuyển sang)
export function relayLogQuery(zoneId: string, from: string, to: string) {
  return infiniteQueryOptions({
    queryKey: ['analytics', 'relay-log', zoneId, from, to],
    queryFn: ({ pageParam }) =>
      analyticsApi.getRelayLog(zoneId, from, to, pageParam, PAGE_SIZE).then(response => ({
        items: response.data.data,
        total: response.data.meta?.total ?? 0,
      })),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((count, page) => count + page.items.length, 0)
      return loaded < lastPage.total && lastPage.items.length > 0 ? pages.length + 1 : undefined
    },
    enabled: Boolean(zoneId),
  })
}

// Nhật ký relay của một Zone trong một khoảng, mới nhất trước (ENV-FR-031): tải thêm từng trang theo meta.total
export function useRelayLog(zoneId: string, from: string, to: string) {
  return useInfiniteQuery(relayLogQuery(zoneId, from, to))
}
