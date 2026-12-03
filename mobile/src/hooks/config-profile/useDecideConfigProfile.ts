import { useMutation, useQueryClient } from '@tanstack/react-query'
import { profileApi } from '@/services/api/profile.api'

// Chuyên gia duyệt (DRAFT → APPROVED) hoặc lưu trữ (APPROVED → ARCHIVED) hồ sơ; xong thì tải lại hồ sơ, việc chờ và lịch sử quyết định
export function useDecideConfigProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ profileId, decision }: { profileId: string; decision: 'approve' | 'archive' }) =>
      (decision === 'approve' ? profileApi.approve(profileId) : profileApi.archive(profileId)).then(response => response.data.data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['config-profiles'] })
      void queryClient.invalidateQueries({ queryKey: ['expert-activity'] })
    },
  })
}
