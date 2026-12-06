import { useQueries } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'
import type { CoefficientProposal } from '@/types'
import { getFarmLoadErrors } from '@/utils/expertActivity.utils'
import { fetchAllPages, MAX_PAGE_LIMIT } from '@/utils/pagination.utils'

// Gợi ý hệ số chủ trại đã gửi chuyên gia ở nhiều farm (EXPERT-FR-011), mỗi farm tải đủ mọi trang, gộp lại mới nhất trước; status một
// trạng thái, bỏ trống là mọi trạng thái
export function useProposalsOfFarms(farmIds: string[], enabled: boolean, status?: string) {
  return useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'proposals-all', farmId, status ?? 'all'],
      queryFn: () =>
        fetchAllPages(page =>
          expertActivityApi
            .listProposals({ farmId, page, limit: MAX_PAGE_LIMIT, status })
            .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
        ),
      enabled,
    })),
    combine: results => ({
      proposals: results
        .flatMap(result => result.data ?? [])
        .sort((first: CoefficientProposal, second: CoefficientProposal) => second.created_at.localeCompare(first.created_at)),
      isLoading: enabled && results.some(result => result.isLoading),
      // Một phần farm lỗi thì vẫn hiện phần đã tải (hasFailedFarm), chỉ báo lỗi cả màn khi mọi farm đều lỗi
      ...getFarmLoadErrors(results.map(result => result.isError)),
      refetch: () => Promise.all(results.map(result => result.refetch())),
    }),
  })
}
