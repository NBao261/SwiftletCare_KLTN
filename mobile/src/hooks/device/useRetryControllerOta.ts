import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Gửi lại bản firmware Quản trị viên đã gửi mà không lên được (FARM-FR-013): Farm Owner và kỹ thuật viên nhà được giao. Xong hay
// bị từ chối đều tải lại danh sách controller, vì 409 có thể là bản đã lên rồi hoặc thiết bị vừa mất kết nối
export function useRetryControllerOta() {
  const queryClient = useQueryClient()
  const refreshControllers = () => queryClient.invalidateQueries({ queryKey: ['devices', 'sensor-nodes'] })

  return useMutation({
    mutationFn: (sensorNodeId: string) => deviceApi.retryOta(sensorNodeId).then(response => response.data.data),
    onSuccess: () => refreshControllers(),
    onError: () => refreshControllers(),
  })
}
