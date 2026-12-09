import { useMutation, useQueryClient } from '@tanstack/react-query'
import { replacementRequestsApi, type ListReplacementRequestsQuery } from '@/apis/admin/replacementRequests.api'
import { usePaginatedListQuery } from '@/hooks/common/usePaginatedListQuery'
import type { ReplacementRequest } from '@/types'

const KEY = 'admin-replacement-requests'

export function useReplacementRequests(query: ListReplacementRequestsQuery, options?: { enabled?: boolean; refetchInterval?: number }) {
  return usePaginatedListQuery<ReplacementRequest>(
    [KEY, query.status, query.page, query.limit],
    () => replacementRequestsApi.list(query),
    query.page ?? 1,
    query.limit ?? 10,
    options,
  )
}

// Cấp máy làm đổi cả yêu cầu lẫn kho (máy đã cấp không còn chọn được)
export function useAllocateReplacement() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ workOrderId, provisionedDeviceId }: { workOrderId: string; provisionedDeviceId: string }) =>
      replacementRequestsApi.allocate(workOrderId, provisionedDeviceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [KEY] })
      void queryClient.invalidateQueries({ queryKey: ['admin-device-stock'] })
    },
  })
}
