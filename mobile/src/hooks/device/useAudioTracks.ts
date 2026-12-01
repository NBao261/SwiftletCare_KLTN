import { useQuery } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// file_url ký tạm 1 giờ: lấy lại trước khi hết hạn
const STALE_MS = 30 * 60 * 1000

// Danh mục bài loa ru của một controller (ENV-FR-013c)
export function useAudioTracks(sensorNodeId: string, isEnabled: boolean) {
  return useQuery({
    queryKey: ['devices', 'audio-tracks', sensorNodeId],
    queryFn: () => deviceApi.listAudioTracks(sensorNodeId).then(response => response.data.data),
    enabled: isEnabled && Boolean(sensorNodeId),
    staleTime: STALE_MS,
  })
}
