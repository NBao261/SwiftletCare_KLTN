import { useMutation, useQueryClient } from '@tanstack/react-query'
import { deviceApi } from '@/services/api/device.api'
import type { UpdateSpeakerSchedulePayload } from '@/types'

// Lưu lịch loa ru và âm lượng của một controller (ENV-FR-013b, chỉ Farm Owner); tải lại danh sách controller để thấy lịch mới
export function useUpdateSpeakerSchedule() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ sensorNodeId, payload }: { sensorNodeId: string; payload: UpdateSpeakerSchedulePayload }) =>
      deviceApi.updateSpeakerSchedule(sensorNodeId, payload).then(response => response.data.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['devices', 'sensor-nodes'] }),
  })
}
