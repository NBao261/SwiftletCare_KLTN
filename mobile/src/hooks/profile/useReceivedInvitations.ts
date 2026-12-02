import { useQuery } from '@tanstack/react-query'
import { invitationApi } from '@/services/api/invitation.api'

// Lời mời đang chờ của người đăng nhập (AUTH-FR-010), để trang chi tiết thông báo "Lời mời tham gia trang trại" tìm đúng lời mời.
// Có token trả lời nên không giữ cache khi rời trang (gcTime 0)
export function useReceivedInvitations(enabled: boolean) {
  return useQuery({
    queryKey: ['invitations', 'received'],
    queryFn: () => invitationApi.received().then(response => response.data.data),
    enabled,
    gcTime: 0,
  })
}
