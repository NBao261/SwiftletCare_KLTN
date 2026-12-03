import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  maintenanceApi,
  type CreateMaintenancePlanInput,
  type MaintenancePlanFields,
} from '@/services/api/maintenance.api'

// Chủ trại tạo kế hoạch bảo trì mới (planId rỗng) hoặc sửa chu kỳ, checklist, nguồn, ghi chú của kế hoạch có sẵn (OPS-FR-005); xong
// thì đọc lại các danh sách kế hoạch và khối bảo trì ở Trang chủ
export function useSaveMaintenancePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { planId: string; fields: MaintenancePlanFields } | { planId: null; plan: CreateMaintenancePlanInput }) =>
      (input.planId === null
        ? maintenanceApi.createPlan(input.plan)
        : maintenanceApi.updatePlan(input.planId, input.fields)
      ).then(response => response.data.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maintenance'] }),
  })
}
