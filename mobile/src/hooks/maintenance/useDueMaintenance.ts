import { useQuery } from '@tanstack/react-query'
import { maintenanceApi } from '@/services/api/maintenance.api'

// Kế hoạch bảo trì đến hạn hoặc quá hạn, quá hạn trước (OPS-FR-006): mọi nhà người dùng được xem (khối ở Trang chủ), hoặc theo
// phạm vi farm / nhà của màn Bảo trì định kỳ
export function useDueMaintenance(enabled = true, scope: { farmId?: string; houseId?: string } = {}) {
  return useQuery({
    queryKey: ['maintenance', 'due', scope],
    queryFn: () => maintenanceApi.listDue(scope).then(response => response.data.data),
    enabled,
  })
}
