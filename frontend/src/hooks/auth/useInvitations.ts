import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { invitationApi } from '@/apis/auth/invitations.api'

// xem trước lời mời qua token, không cần đăng nhập
export function useInvitationPreview(token: string | undefined) {
  return useQuery({
    queryKey: ['invitation', token],
    queryFn: () => invitationApi.getByToken(token!).then(r => r.data.data),
    enabled: !!token,
    retry: false,
  })
}

// Mở từ thông báo trong ứng dụng: chỉ khi đã đăng nhập
export function useReceivedInvitations(enabled: boolean) {
  return useQuery({
    queryKey: ['invitation', 'received'],
    queryFn: () => invitationApi.received().then(r => r.data.data),
    enabled,
  })
}

// Backend xoá thông báo của lời mời đã trả lời: tải lại hộp thông báo; chấp nhận thì có thêm trang trại
export function useAcceptInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => invitationApi.accept(token),
    onSuccess: () => {
      for (const key of ['invitation', 'notifications', 'farms']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
}

// thay đăng ký công khai: tạo tài khoản từ link lời mời, tài khoản vào ngay farm của lời mời
export function useCreateAccountFromInvitation() {
  return useMutation({
    mutationFn: ({ token, ...input }: { token: string; full_name: string; password: string }) =>
      invitationApi.createAccount(token, input),
  })
}

export function useDeclineInvitation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (token: string) => invitationApi.decline(token),
    onSuccess: () => {
      for (const key of ['invitation', 'notifications']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
  })
}
