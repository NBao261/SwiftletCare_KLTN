import { useQueries } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Bộ điều khiển và camera gỡ trong 24 giờ còn khôi phục được (FARM-FR-008), như khối "Đã gỡ trong 24 giờ" của web. Khoá nằm dưới
// ['devices', 'sensor-nodes' | 'camera-nodes'] nên gỡ, thay, dời hay khôi phục thiết bị đều làm mới luôn danh sách này
export function useRemovedDevices(enabled: boolean) {
  return useQueries({
    queries: [
      {
        queryKey: ['devices', 'sensor-nodes', 'removed'],
        queryFn: () => deviceApi.listRemovedSensorNodes().then(response => response.data.data),
        enabled,
      },
      {
        queryKey: ['devices', 'camera-nodes', 'removed'],
        queryFn: () => deviceApi.listRemovedCameraNodes().then(response => response.data.data),
        enabled,
      },
    ],
    combine: ([controllersResult, camerasResult]) => ({
      controllers: controllersResult.data ?? [],
      cameras: camerasResult.data ?? [],
      isError: controllersResult.isError || camerasResult.isError,
      refetch: () => Promise.all([controllersResult.refetch(), camerasResult.refetch()]),
    }),
  })
}
