import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateAlertQueries } from '@/config/queryClient'
import { workOrderApi } from '@/services/api/workOrder.api'
import type { CompleteWorkOrderInput } from '@/types'
import { readApiError } from '@/utils/apiError.utils'

// Báo đã làm xong một Work Order kèm nguyên nhân, việc đã làm, ảnh (OPS-FR-002, ALERT-FR-018): xong thì tải lại Work Order và
// cảnh báo (nguyên nhân và ảnh cũng lưu vào cảnh báo). Work Order vừa đổi trạng thái (409) hoặc ảnh bị từ chối (400, có thể vì số
// ảnh đã gửi vừa đổi) thì tải lại Work Order
export function useCompleteWorkOrder(workOrderId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CompleteWorkOrderInput) => workOrderApi.complete(workOrderId, input),
    // Work Order phòng ngừa: kế hoạch bảo trì của nó cũng đổi (G-22); phiếu lắp đặt: dòng của kế hoạch lắp đặt (FARM-FR-019)
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
        queryClient.invalidateQueries({ queryKey: ['maintenance'] }),
        queryClient.invalidateQueries({ queryKey: ['installation-plans'] }),
        invalidateAlertQueries(queryClient),
      ]),
    onError: error => {
      const { status } = readApiError(error)
      if (status === 409 || status === 400) void queryClient.invalidateQueries({ queryKey: ['work-orders'] })
    },
  })
}
