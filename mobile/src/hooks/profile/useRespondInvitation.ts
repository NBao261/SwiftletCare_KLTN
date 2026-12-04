import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateNotificationQueries } from '@/config/queryClient'
import { invitationApi } from '@/services/api/invitation.api'

export type InvitationAnswer = 'accept' | 'decline'

// Chấp nhận hoặc từ chối một lời mời bằng token (AUTH-FR-010), như web. Backend xoá thông báo của lời mời đã trả lời nên tải lại
// chuông; chấp nhận thì có thêm farm. Không thử lại: lần gửi thứ hai sẽ gặp 409
export function useRespondInvitation() {
  const queryClient = useQueryClient()

  return useMutation({
    retry: false,
    mutationFn: ({ token, answer }: { token: string; answer: InvitationAnswer }) =>
      answer === 'accept' ? invitationApi.accept(token) : invitationApi.decline(token),
    onSuccess: (_response, { answer }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['invitations', 'received'] }),
        invalidateNotificationQueries(queryClient),
        answer === 'accept' ? queryClient.invalidateQueries({ queryKey: ['farms'] }) : undefined,
      ]),
  })
}
