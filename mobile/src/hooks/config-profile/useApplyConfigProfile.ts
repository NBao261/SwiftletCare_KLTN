import { useMutation, useQueryClient } from '@tanstack/react-query'
import { profileApi } from '@/services/api/profile.api'

// Chủ trại áp hồ sơ đã duyệt cho các nhà (EXPERT-FR-015): mọi zone nhận giá trị và một phiên bản cấu hình mới, nên tải lại hồ sơ
// (lần áp), zone (ngưỡng, hệ số) và việc chờ (đề xuất hệ số bị thay, mục duyệt chuyển ADJUSTED)
export function useApplyConfigProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ profileId, houseIds }: { profileId: string; houseIds: string[] }) =>
      profileApi.apply(profileId, houseIds).then(response => response.data.data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['config-profiles'] })
      void queryClient.invalidateQueries({ queryKey: ['zones'] })
      void queryClient.invalidateQueries({ queryKey: ['expert-activity'] })
    },
  })
}
