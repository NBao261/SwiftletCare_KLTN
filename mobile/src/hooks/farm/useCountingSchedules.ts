import { useQueries } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'
import type { CountingScheduleView } from '@/types'

// Lịch đếm chim của nhiều nhà (VISION-FR-019) cho lịch ở Trang chủ chuyên gia: mỗi nhà một query, cùng khoá với useCountingSchedule
// nên Cài đặt nhà và Trang chủ dùng chung dữ liệu, sửa lịch xong cả hai cùng tải lại
export function useCountingSchedules(houseIds: readonly string[]) {
  const queries = useQueries({
    queries: houseIds.map(houseId => ({
      queryKey: ['counting-schedule', houseId],
      queryFn: () => farmApi.getCountingSchedule(houseId).then(response => response.data.data),
    })),
  })
  const views: CountingScheduleView[] = queries.flatMap(query => (query.data ? [query.data] : []))
  return {
    views,
    isLoading: queries.some(query => query.isLoading),
    isError: queries.some(query => query.isError),
    refetch: () => Promise.all(queries.map(query => query.refetch())),
  }
}
