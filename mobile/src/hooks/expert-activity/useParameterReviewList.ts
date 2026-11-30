import { useInfiniteQuery } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'

const PAGE_SIZE = 20

// Thay đổi ngưỡng, hệ số của Farm Owner gửi chuyên gia duyệt (EXPERT-FR-010), mới nhất trước, tải thêm theo meta
// status: chỉ lấy một trạng thái (chuyên gia đọc mục còn chờ), bỏ trống là mọi trạng thái
export function useParameterReviewList(farmId: string, enabled: boolean, status?: string) {
  return useInfiniteQuery({
    queryKey: ['expert-activity', 'reviews', farmId, status ?? 'all'],
    queryFn: ({ pageParam }) =>
      expertActivityApi.listReviews({ farmId, page: pageParam, limit: PAGE_SIZE, status }).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: enabled && Boolean(farmId),
  })
}
