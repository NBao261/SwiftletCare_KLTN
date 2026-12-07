import { describe, expect, it } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { refreshVisibleData } from '@/hooks/common/useLiveDataSync'

describe('refreshVisibleData', () => {
  it('đánh dấu cũ mọi truy vấn trừ truy vấn tự loại ra', async () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['alerts'], [])
    queryClient.getQueryCache().build(queryClient, { queryKey: ['address-suggestions'], meta: { liveSync: false } }).setData([])
    await refreshVisibleData(queryClient)
    expect(queryClient.getQueryState(['alerts'])?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(['address-suggestions'])?.isInvalidated).toBe(false)
  })
})
