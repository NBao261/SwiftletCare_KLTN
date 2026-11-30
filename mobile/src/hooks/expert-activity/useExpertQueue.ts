import { useQuery } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'

// Việc đang chờ chuyên gia của một farm (GET /expert-activity/queue): một lần gọi cho mọi nhóm, mỗi nhóm có tổng số và tối đa 5
// việc đầu. Chỉ chuyên gia gọi được (vai khác 403)
export function useExpertQueue(farmId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['expert-activity', 'queue', farmId],
    queryFn: () => expertActivityApi.getQueue(farmId ?? '').then(response => response.data.data),
    enabled: enabled && Boolean(farmId),
  })
}
