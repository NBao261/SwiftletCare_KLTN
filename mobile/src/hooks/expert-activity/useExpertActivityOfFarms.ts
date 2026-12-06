import { useQueries } from '@tanstack/react-query'
import { expertActivityApi } from '@/services/api/expertActivity.api'
import type { ExpertActivityEntry } from '@/types'
import { getFarmLoadErrors } from '@/utils/expertActivity.utils'
import { fetchAllPages, MAX_PAGE_LIMIT } from '@/utils/pagination.utils'

// Lịch sử quyết định của nhiều farm (màn Hoạt động chuyên gia của chủ trại, mặc định "Tất cả trang trại" — user 05/12/2026): mỗi farm
// tải đủ mọi trang, gộp lại mới nhất trước. type lọc một loại, houseId một nhà (chỉ có nghĩa khi xem một farm)
export function useExpertActivityOfFarms(farmIds: string[], enabled: boolean, type?: string, houseId?: string) {
  return useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['expert-activity', 'decisions-all', farmId, type, houseId],
      queryFn: () =>
        fetchAllPages(page =>
          expertActivityApi
            .listActivity({ farmId, page, limit: MAX_PAGE_LIMIT, type, houseId })
            .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
        ),
      enabled,
    })),
    combine: results => ({
      entries: results
        .flatMap(result => result.data ?? [])
        .sort((first: ExpertActivityEntry, second: ExpertActivityEntry) => second.created_at.localeCompare(first.created_at)),
      isLoading: enabled && results.some(result => result.isLoading),
      // Một phần farm lỗi thì vẫn hiện phần đã tải (hasFailedFarm), chỉ báo lỗi cả màn khi mọi farm đều lỗi
      ...getFarmLoadErrors(results.map(result => result.isError)),
      refetch: () => Promise.all(results.map(result => result.refetch())),
    }),
  })
}
