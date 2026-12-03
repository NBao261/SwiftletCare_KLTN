import { useQuery } from '@tanstack/react-query'
import { profileApi } from '@/services/api/profile.api'

// Một hồ sơ cấu hình (mở từ danh sách, hàng việc chờ hoặc thông báo config_profile)
export function useConfigProfile(profileId: string | undefined) {
  return useQuery({
    queryKey: ['config-profiles', 'detail', profileId],
    queryFn: () => profileApi.getDetail(profileId ?? '').then(response => response.data.data),
    enabled: Boolean(profileId),
  })
}
