import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useReceivedInvitations } from '@/hooks/auth/useInvitations'
import { Card } from '@/components/ui'
import LoadingSkeleton from '@/components/ui/LoadingSkeleton'
import { getRoleHomePath } from '@/constants/roles'
import { useDocumentTitle } from '@/hooks/common/useDocumentTitle'
import { t } from '@/i18n'

// Mở từ thông báo "Lời mời tham gia trang trại": tìm lời mời rồi sang trang chấp nhận / từ chối như link trong thư
export default function ReceivedInvitationPage() {
  useDocumentTitle(t('Lời mời tham gia trang trại'))
  const { id } = useParams<{ id: string }>()
  const { user, isAuthenticated } = useAuthStore()
  const { data, isLoading, isError } = useReceivedInvitations(isAuthenticated)

  if (!isAuthenticated) return <Navigate to={`/login?returnTo=${encodeURIComponent(`/invitations/received/${id ?? ''}`)}`} replace />
  if (isLoading) return <div className="mx-auto max-w-md px-4 py-16"><LoadingSkeleton className="h-64 w-full" /></div>

  const invitation = data?.find(item => item._id === id)
  if (invitation) return <Navigate to={`/invitations/${invitation.token}`} replace />

  // Đã trả lời (kể cả qua thư), hết hạn, hoặc trang trại đã bị xoá
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Card size="lg" className="w-full max-w-md text-center">
        <h1 className="text-xl font-bold text-charcoal">{t(isError ? 'Không tải được lời mời' : 'Lời mời không còn hiệu lực')}</h1>
        <p className="mt-2 text-sm text-warmGray">
          {t(isError ? 'Kiểm tra kết nối rồi mở lại thông báo.' : 'Lời mời đã được trả lời, đã hết hạn hoặc trang trại đã bị xoá.')}
        </p>
        <Link to={getRoleHomePath(user?.role)} className="mt-6 inline-block font-semibold text-charcoal underline">{t('Về trang chủ')}</Link>
      </Card>
    </div>
  )
}
