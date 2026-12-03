import { useMutation, useQueryClient } from '@tanstack/react-query'
import { maintenanceApi } from '@/services/api/maintenance.api'

// Chủ trại xoá kế hoạch bảo trì (OPS-FR-005): kế hoạch không đến hạn nữa, phiếu phòng ngừa chưa báo xong bị huỷ; xong thì đọc lại
// kế hoạch và phiếu công việc
export function useRetireMaintenancePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (planId: string) => maintenanceApi.retirePlan(planId).then(response => response.data.data),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['maintenance'] }),
        queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
      ]),
  })
}
