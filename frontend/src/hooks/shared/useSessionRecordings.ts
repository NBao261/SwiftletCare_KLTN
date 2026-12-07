import { useQuery } from '@tanstack/react-query'

import { streamApi } from '@/apis/shared/stream.api'

// Các phiên đếm đã ghi của 1 camera trong một ngày (giờ Việt Nam)
export function useSessionRecordings(cameraNodeId: string | undefined, date: string) {
  return useQuery({
    queryKey: ['camera-nodes', cameraNodeId, 'recordings', date],
    queryFn: () => streamApi.recordings(cameraNodeId!, date).then(response => response.data.data),
    enabled: !!cameraNodeId,
  })
}
