import { useInfiniteQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import { toInferredAlertParams, type InferredAlertFilter } from '@/utils/alertList.utils'

const PAGE_SIZE = 20

// Cảnh báo suy luận theo kết luận của chuyên gia (EXPERT-FR-003), như trang Kiểm chứng cảnh báo của web: lọc và phân trang ở server,
// mới nhất trước, tải thêm theo meta.total
export function useInferredAlerts(filter: InferredAlertFilter, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['alerts', 'inferred', filter],
    queryFn: ({ pageParam }) =>
      alertApi.list(toInferredAlertParams(filter, pageParam, PAGE_SIZE)).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: enabled && Boolean(filter.farmId),
  })
}
