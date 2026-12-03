import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import { toInferredAlertParams, type InferredAlertFilter } from '@/utils/alertList.utils'

// Số cảnh báo suy luận khớp bộ lọc, ví dụ số chờ kiểm chứng trên tab và ở mục Trang chủ — chỉ đọc meta.total của một trang 1 dòng
export function useInferredAlertCount(filter: InferredAlertFilter, enabled: boolean) {
  return useQuery({
    queryKey: ['alerts', 'inferred-count', filter],
    queryFn: () => alertApi.list(toInferredAlertParams(filter, 1, 1)).then(response => response.data.meta?.total ?? 0),
    enabled: enabled && Boolean(filter.farmId),
  })
}
