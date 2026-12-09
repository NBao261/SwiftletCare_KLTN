import { useQuery } from '@tanstack/react-query'

import { analyticsApi } from '@/apis/farm-owner/analytics.api'
import type { RecordedSession } from '@/apis/shared/stream.api'

// Số chim ra, vào mỗi 5 phút trong khung của một phiên, để đánh dấu đoạn đông trên thanh xem lại
export function useSessionBirdBuckets(houseId: string | undefined, session: RecordedSession | undefined) {
  return useQuery({
    queryKey: ['analytics', 'bird-count-buckets', 'replay', houseId, session?.start, session?.end],
    queryFn: () => analyticsApi.houseBirdCountBuckets(houseId!, { from: session!.start, to: session!.end }).then(response => response.data.data.buckets),
    enabled: Boolean(houseId && session),
  })
}
