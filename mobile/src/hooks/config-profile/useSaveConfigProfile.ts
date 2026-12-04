import { useMutation, useQueryClient } from '@tanstack/react-query'
import { profileApi } from '@/services/api/profile.api'
import type { ConfigProfileInput } from '@/types'

interface SaveConfigProfileInput {
  farmId: string
  // Có thì sửa hồ sơ DRAFT đó, không thì soạn hồ sơ mới
  profileId?: string
  input: ConfigProfileInput
}

// Soạn hoặc sửa hồ sơ DRAFT; xong thì tải lại danh sách hồ sơ và việc chờ chuyên gia (hồ sơ chủ trại soạn là việc của chuyên gia)
export function useSaveConfigProfile() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ farmId, profileId, input }: SaveConfigProfileInput) =>
      (profileId ? profileApi.update(profileId, input) : profileApi.create(farmId, input)).then(response => response.data.data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['config-profiles'] })
      void queryClient.invalidateQueries({ queryKey: ['expert-activity'] })
    },
  })
}
