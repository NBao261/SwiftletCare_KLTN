import { useMutation } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Phát thử một bài trên loa ngay (ENV-FR-013c, chỉ Farm Owner): tự dừng sau tối đa 5 phút rồi quay về lịch; controller phải ONLINE
export function usePlayAudioTrack() {
  return useMutation({
    mutationFn: ({ sensorNodeId, trackId }: { sensorNodeId: string; trackId: string }) =>
      deviceApi.playAudioTrack(sensorNodeId, trackId),
  })
}
