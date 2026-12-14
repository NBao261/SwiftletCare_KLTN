import { useQuery } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Camera đã gỡ của một nhà còn bản ghi để xem lại (gỡ trong 15 ngày, BR-36). Khoá nằm dưới ['devices', 'camera-nodes'] nên gỡ hay
// khôi phục camera cũng làm mới danh sách này
export function useRemovedRecordedCameras(houseId: string) {
  return useQuery({
    queryKey: ['devices', 'camera-nodes', 'removed-recordings', houseId],
    queryFn: () => deviceApi.listRemovedRecordedCameras(houseId).then(response => response.data.data),
    enabled: Boolean(houseId),
  })
}
