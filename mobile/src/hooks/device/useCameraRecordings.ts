import { useQuery } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Link video ký hết hạn sau 1 giờ: coi dữ liệu cũ sau 30 phút để lần mở lại lấy link mới trước khi link hết hạn
const RECORDINGS_STALE_MS = 30 * 60 * 1000

// Hai phiên đếm đã ghi hình của một camera trong một ngày giờ Việt Nam (VISION-FR-021)
export function useCameraRecordings(cameraId: string | null, date: string) {
  return useQuery({
    queryKey: ['devices', 'recordings', cameraId, date],
    queryFn: () => deviceApi.getRecordings(cameraId as string, date).then(response => response.data.data),
    enabled: Boolean(cameraId),
    staleTime: RECORDINGS_STALE_MS,
  })
}
