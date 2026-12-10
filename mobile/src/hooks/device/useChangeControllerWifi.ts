import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Đổi Wi-Fi của một controller đang trực tuyến từ xa (FARM-FR-003b): Farm Owner và kỹ thuật viên nhà được giao. Xong (hay 409 vì
// thiết bị vừa mất kết nối) thì tải lại danh sách controller để sheet thấy trạng thái đổi Wi-Fi và trạng thái kết nối mới
export function useChangeControllerWifi() {
  const queryClient = useQueryClient()
  const refreshControllers = () => queryClient.invalidateQueries({ queryKey: ['devices', 'sensor-nodes'] })

  return useMutation({
    mutationFn: ({ sensorNodeId, ssid, password }: { sensorNodeId: string; ssid: string; password: string }) =>
      deviceApi.changeWifi(sensorNodeId, { ssid, password }).then(response => response.data.data),
    onSuccess: () => refreshControllers(),
    onError: () => refreshControllers(),
  })
}
