import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Xoá bài khỏi danh mục (ENV-FR-013c, chỉ Farm Owner); file trên thẻ SD vẫn còn, bài đang phát theo lịch thì backend trả 409
export function useDeleteAudioTrack() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ sensorNodeId, trackId }: { sensorNodeId: string; trackId: string }) =>
      deviceApi.deleteAudioTrack(sensorNodeId, trackId),
    onSuccess: (_response, { sensorNodeId }) =>
      queryClient.invalidateQueries({ queryKey: ['devices', 'audio-tracks', sensorNodeId] }),
  })
}
