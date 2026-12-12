import { useQueries } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'
import type { ParameterReview, ParameterReviewKind } from '@/types'
import { getFarmLoadErrors } from '@/utils/expertActivity.utils'
import { fetchAllPages, MAX_PAGE_LIMIT } from '@/utils/pagination.utils'

// Mục duyệt của nhiều farm (EXPERT-FR-010, OPS-FR-010), mỗi farm tải đủ mọi trang, gộp lại mới nhất trước. kind: thay đổi của chủ
// trại (CHANGE) hay đề xuất sửa thông số từ hiện trường (PROPOSAL), như web; status một trạng thái, bỏ trống là mọi trạng thái
export function useParameterReviewsOfFarms(farmIds: string[], enabled: boolean, kind: ParameterReviewKind, status?: string) {
  return useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'reviews-all', farmId, kind, status ?? 'all'],
      queryFn: () =>
        fetchAllPages(page =>
          expertActivityApi
            .listReviews({ farmId, page, limit: MAX_PAGE_LIMIT, status, kind })
            .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
        ),
      enabled,
    })),
    combine: results => ({
      reviews: results
        .flatMap(result => result.data ?? [])
        .sort((first: ParameterReview, second: ParameterReview) => second.updated_at.localeCompare(first.updated_at)),
      isLoading: enabled && results.some(result => result.isLoading),
      // Một phần farm lỗi thì vẫn hiện phần đã tải (hasFailedFarm), chỉ báo lỗi cả màn khi mọi farm đều lỗi
      ...getFarmLoadErrors(results.map(result => result.isError)),
      refetch: () => Promise.all(results.map(result => result.refetch())),
    }),
  })
}
