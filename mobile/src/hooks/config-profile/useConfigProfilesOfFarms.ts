import { useQueries } from '@tanstack/react-query'
import { profileApi } from '@/services/api/profile.api'
import type { ConfigProfile, ConfigProfileStatus } from '@/types'
import { MAX_PAGE_LIMIT, fetchAllPages } from '@/utils/pagination.utils'

// Thư viện hồ sơ (user, 01/12/2026): hồ sơ của mọi farm người dùng thuộc về, gộp một danh sách mới sửa trước, để soạn một lần rồi
// dùng ở farm khác. Backend vẫn giữ hồ sơ theo farm, nên mỗi farm tải đủ mọi trang theo meta.total rồi gộp
export function useConfigProfilesOfFarms(farmIds: string[], status: ConfigProfileStatus | undefined, enabled: boolean) {
  const queries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['config-profiles', farmId, status ?? 'all', 'all-pages'],
      queryFn: () =>
        fetchAllPages(page =>
          profileApi
            .list(farmId, status, page, MAX_PAGE_LIMIT)
            .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
        ),
      enabled,
    })),
  })
  const profiles: ConfigProfile[] = queries
    .flatMap(query => query.data ?? [])
    .sort((first, second) => second.updated_at.localeCompare(first.updated_at))
  return {
    profiles,
    isLoading: queries.some(query => query.isLoading),
    isError: queries.some(query => query.isError),
    refetch: () => Promise.all(queries.map(query => query.refetch())),
  }
}
