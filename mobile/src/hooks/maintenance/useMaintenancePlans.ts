import { useInfiniteQuery } from '@tanstack/react-query'
import { maintenanceApi, type MaintenancePlanListParams } from '@/services/api/maintenance.api'

const PAGE_SIZE = 20

// Kế hoạch bảo trì theo phạm vi farm / nhà và trạng thái (không có trạng thái = mọi kế hoạch chưa xoá), tải thêm theo meta.total
// (OPS-FR-005)
export function useMaintenancePlans(filters: Omit<MaintenancePlanListParams, 'page' | 'limit'>, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['maintenance', 'plans', filters],
    queryFn: ({ pageParam }) =>
      maintenanceApi.listPlans({ ...filters, page: pageParam, limit: PAGE_SIZE }).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled,
  })
}
