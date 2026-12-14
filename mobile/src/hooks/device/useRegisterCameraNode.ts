import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi, type RegisterCameraNodePayload } from '@/services/api/device.api'

// Đăng ký camera AI vào một nhà bằng mã trên nhãn (FARM-FR-004). gcTime 0: bỏ biến của mutation
// (có mã kích hoạt) khỏi bộ nhớ ngay khi màn đóng, không giữ mã trong cache. Máy của một dòng kế hoạch lắp đặt: dòng đó có thiết
// bị, nên tải lại cả kế hoạch
export function useRegisterCameraNode() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: RegisterCameraNodePayload) =>
      deviceApi.registerCameraNode(payload).then(response => response.data.data),
    gcTime: 0,
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['devices', 'camera-nodes'] }),
        queryClient.invalidateQueries({ queryKey: ['installation-plans'] }),
        queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
      ]),
  })
}
