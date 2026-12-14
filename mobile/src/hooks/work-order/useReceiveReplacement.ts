import { useMutation, useQueryClient } from '@tanstack/react-query'
import { workOrderApi } from '@/services/api/workOrder.api'

// Nhận máy thay Quản trị viên đã cấp bằng mã trên nhãn (OPS-FR-011): xong thì phiếu về Đang làm, tải lại phiếu, danh sách và kế
// hoạch lắp đặt (máy thay của một dòng kế hoạch)
export function useReceiveReplacement(workOrderId: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (deviceId: string) => workOrderApi.receiveReplacement(workOrderId, deviceId),
    onSuccess: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: ['work-orders'] }), queryClient.invalidateQueries({ queryKey: ['installation-plans'] })]),
  })
}
