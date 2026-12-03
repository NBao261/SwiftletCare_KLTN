import { useQuery } from '@tanstack/react-query'
import { maintenanceApi } from '@/services/api/maintenance.api'
import { MAX_PAGE_LIMIT, fetchAllPages } from '@/utils/pagination.utils'

// Mọi kế hoạch bảo trì còn dùng của các farm người dùng được xem, tải đủ mọi trang một lần (OPS-FR-005): lịch ở Trang chủ chuyên gia
// cần cả hạn kế tiếp lẫn kế hoạch đến hạn. Khoá bắt đầu bằng 'maintenance' nên ghi bảo trì xong (Work Order phòng ngừa) tải lại luôn
export function useAllMaintenancePlans(enabled = true) {
  return useQuery({
    queryKey: ['maintenance', 'plans', 'all-pages'],
    queryFn: () =>
      fetchAllPages(page =>
        maintenanceApi
          .listPlans({ page, limit: MAX_PAGE_LIMIT })
          .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
      ),
    enabled,
  })
}
