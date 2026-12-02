import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Đánh dấu đã / chưa chép file của bài vào thẻ SD (ENV-FR-013c, chỉ Farm Owner)
export function useSetAudioTrackSynced() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ sensorNodeId, trackId, isSynced }: { sensorNodeId: string; trackId: string; isSynced: boolean }) =>
      deviceApi.setAudioTrackSynced(sensorNodeId, trackId, isSynced).then(response => response.data.data),
    onSuccess: (_track, { sensorNodeId }) =>
      queryClient.invalidateQueries({ queryKey: ['devices', 'audio-tracks', sensorNodeId] }),
  })
}
