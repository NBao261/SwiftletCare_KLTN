import { useMutation } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'

// Dừng phát thử (ENV-FR-013c, chỉ Farm Owner); đang trong khung giờ thì controller phát lại bài theo lịch
export function useStopAudio() {
  return useMutation({
    mutationFn: (sensorNodeId: string) => deviceApi.stopAudio(sensorNodeId),
  })
}
