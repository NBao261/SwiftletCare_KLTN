import { useInfiniteQuery } from '@tanstack/react-query'
import { profileApi } from '@/services/api/profile.api'
import type { ConfigProfileStatus } from '@/types'

const PAGE_SIZE = 20

// Hồ sơ cấu hình của farm theo trạng thái, mới sửa trước, tải thêm theo meta (EXPERT-FR-014)
export function useConfigProfiles(farmId: string, status: ConfigProfileStatus | undefined) {
  return useInfiniteQuery({
    queryKey: ['config-profiles', farmId, status ?? 'all'],
    queryFn: ({ pageParam }) => profileApi.list(farmId, status, pageParam, PAGE_SIZE).then(response => response.data),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((total, page) => total + page.data.length, 0)
      return loaded < (lastPage.meta?.total ?? 0) ? pages.length + 1 : undefined
    },
    enabled: Boolean(farmId),
  })
}
