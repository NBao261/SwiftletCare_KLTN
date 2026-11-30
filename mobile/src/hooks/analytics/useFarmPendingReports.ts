import { useInfiniteQuery } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'

const PAGE_SIZE = 20

// Báo cáo chờ chuyên gia kết luận của cả farm (GET /health-reports?farmId&hasConclusion=false), mới nhất trước; hàng việc chờ chỉ
// trả 5 báo cáo đầu nên Trang chủ chuyên gia tải đủ danh sách ở đây, thêm trang theo meta.total
export function useFarmPendingReports(farmId: string, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['health-reports', 'farm-pending', farmId],
    queryFn: ({ pageParam }) => healthReportApi.listFarmPendingReports(farmId, pageParam, PAGE_SIZE).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: enabled && Boolean(farmId),
  })
}
