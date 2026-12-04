import { useInfiniteQuery } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'

const PAGE_SIZE = 20

// Lịch sử quyết định của chuyên gia trên farm (EXPERT-FR-009), mới nhất trước, tải thêm theo meta. type: một loại quyết định,
// houseId: một nhà; bỏ trống là tất cả
export function useExpertActivityList(farmId: string, enabled: boolean, type?: string, houseId?: string) {
  return useInfiniteQuery({
    queryKey: ['expert-activity', 'decisions', farmId, type, houseId],
    queryFn: ({ pageParam }) =>
      expertActivityApi.listActivity({ farmId, page: pageParam, limit: PAGE_SIZE, type, houseId }).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: enabled && Boolean(farmId),
  })
}
