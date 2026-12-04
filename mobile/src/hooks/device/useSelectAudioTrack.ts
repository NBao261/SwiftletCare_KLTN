import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Đặt bài làm bài phát theo lịch (ENV-FR-013c, chỉ Farm Owner); bài chưa chép thẻ SD thì backend trả 400
export function useSelectAudioTrack() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ sensorNodeId, trackId }: { sensorNodeId: string; trackId: string }) =>
      deviceApi.selectAudioTrack(sensorNodeId, trackId).then(response => response.data.data),
    onSuccess: (_node, { sensorNodeId }) => {
      void queryClient.invalidateQueries({ queryKey: ['devices', 'audio-tracks', sensorNodeId] })
      void queryClient.invalidateQueries({ queryKey: ['devices', 'sensor-nodes'] })
    },
  })
}
