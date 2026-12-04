import { useInfiniteQuery } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'
import type { HouseHealthReportKind } from '@/types'

const PAGE_SIZE = 10

// Báo cáo sức khỏe của một nhà hoặc mọi nhà của farm, lọc theo loại kỳ (không có = mọi loại) và kết luận, mới nhất trước
// (EXPERT-FR-005); tải thêm theo trang bằng meta.total
export function useHealthReports(
  scope: { houseId?: string; farmId?: string },
  filters: { kind?: HouseHealthReportKind; hasConclusion?: boolean },
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: ['health-reports', 'list', scope, filters],
    queryFn: ({ pageParam }) =>
      healthReportApi
        .listHouseReports({ ...scope, ...filters, page: pageParam, limit: PAGE_SIZE })
        .then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: enabled && Boolean(scope.houseId || scope.farmId),
  })
}
