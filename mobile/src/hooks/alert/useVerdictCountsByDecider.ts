import { useQueries } from '@tanstack/react-query'
import { useFarms } from '@/hooks/farm/useFarms'
import { alertApi } from '@/services/api/alert.api'
import { toInferredAlertParams } from '@/utils/alertList.utils'
import { farmHasExpert } from '@/utils/farm.utils'
import { splitVerdictCounts } from '@/utils/verdictCount.utils'

// Số cảnh báo suy luận chờ kiểm chứng của mọi farm, tách phần chủ trại kết luận (farm chưa có chuyên gia) và phần chuyên gia kết luận
// (BR-22) — ô "Kiểm chứng cảnh báo" ở Trang chủ chủ trại. Mỗi farm một request chỉ đọc meta.total; cùng key với useInferredAlertCount
// nên màn Kiểm chứng cảnh báo dùng lại cache
export function useVerdictCountsByDecider(enabled: boolean) {
  const farmsQuery = useFarms()
  const farms = farmsQuery.data?.data ?? []

  return useQueries({
    queries: farms.map(farm => {
      const filter = { farmId: farm._id, verdict: 'pending' as const }
      return {
        queryKey: ['alerts', 'inferred-count', filter],
        queryFn: () => alertApi.list(toInferredAlertParams(filter, 1, 1)).then(response => response.data.meta?.total ?? 0),
        enabled,
      }
    }),
    combine: results => {
      const isLoading = farmsQuery.isLoading || results.some(result => result.isLoading)
      const isError = farmsQuery.isError || results.some(result => result.isError)
      const split = splitVerdictCounts(
        results.map((result, index) => ({ hasExpert: farmHasExpert(farms[index]), count: result.data ?? 0 })),
      )
      return { ...split, isLoading, isError }
    },
  })
}
