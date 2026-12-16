import { useQuery } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router'
import { authApi } from '@/services/api/auth.api'
import { useAuthStore } from '@/stores/authStore'

// Đọc lại tài khoản đang đăng nhập (GET /auth/me) mỗi lần mở màn và khi quay lại app trong lúc màn đang mở (vừa liên kết bot
// Telegram, ALERT-FR-013), rồi ghi vào phiên đang lưu: liên kết Telegram, kênh thông báo và yêu cầu xoá (AUTH-FR-012) đúng như
// máy chủ mà không phải đăng nhập lại. Lỗi thì giữ phiên đang lưu
export function useRefreshCurrentUser() {
  const isFocused = useIsFocused()
  const updateUser = useAuthStore(state => state.updateUser)
  useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      const user = (await authApi.me()).data.data
      // Backend bỏ hẳn trường khi không có yêu cầu xoá (ví dụ đã huỷ trên web), nên ghi rõ null để phiên không giữ mốc cũ
      await updateUser({ ...user, deletion_requested_at: user.deletion_requested_at ?? null })
      return user
    },
    enabled: isFocused,
    staleTime: 0,
    refetchOnWindowFocus: 'always',
  })
}
