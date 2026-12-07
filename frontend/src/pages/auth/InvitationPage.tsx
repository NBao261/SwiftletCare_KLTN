// Người được mời chưa có tài khoản thì tạo ngay tại đây
import { useState, type FormEvent } from 'react'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import { useInvitationPreview, useAcceptInvitation, useDeclineInvitation, useCreateAccountFromInvitation } from '@/hooks/auth/useInvitations'
import { Button, Card, Input } from '@/components/ui'
import LoadingSkeleton from '@/components/ui/LoadingSkeleton'
import { useToastStore } from '@/stores/toastStore'
import { INVITE_ROLE_LABEL } from '@/constants/roles'
import { getRoleHomePath } from '@/constants/roles'
import { useDocumentTitle } from '@/hooks/common/useDocumentTitle'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, validateNewPassword } from '@/validations/common/passwordChange.validation'
import { t } from '@/i18n'

// Khớp spec create-account: full_name ≥ 1 ký tự, password ≥ 8
// Cùng giới hạn với backend (POST /invitations/{token}/create-account)
const FULL_NAME_MAX = 100

export default function InvitationPage() {
  useDocumentTitle(t('Lời mời tham gia trang trại'))
  const { token } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const push = useToastStore(s => s.push)
  const apiErrorMessage = useApiErrorMessage()
  const { user, isAuthenticated } = useAuthStore()
  const { data, isLoading, isError } = useInvitationPreview(token)
  const accept = useAcceptInvitation()
  const decline = useDeclineInvitation()
  const createAccount = useCreateAccountFromInvitation()
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitted, setSubmitted] = useState(false)

  if (isLoading) {
    return <div className="mx-auto max-w-md px-4 py-16"><LoadingSkeleton className="h-64 w-full" /></div>
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4">
        <Card size="lg" className="w-full max-w-md text-center">
          <h1 className="text-xl font-bold text-charcoal">{t('Lời mời không tồn tại')}</h1>
          <p className="mt-2 text-sm text-warmGray">{t('Đường dẫn có thể sai hoặc lời mời đã bị xoá.')}</p>
          <Link to="/login" className="mt-6 inline-block font-semibold text-charcoal underline">{t('Về trang đăng nhập')}</Link>
        </Card>
      </div>
    )
  }

  const { invitation, farm, userExists } = data
  const isExpired = invitation.status !== 'PENDING'
  const loggedInAsInvitedEmail = isAuthenticated && user?.email?.toLowerCase() === invitation.invited_email.toLowerCase()

  function handleAccept() {
    if (!token) return
    accept.mutate(token, {
      // Chấp nhận không đổi role nên về trang nhà của role hiện tại
      onSuccess: () => { push('Đã chấp nhận lời mời'); navigate(getRoleHomePath(user?.role)) },
      onError: (err) => push(apiErrorMessage(err, t('Chấp nhận thất bại')), 'error'),
    })
  }

  const nameError = submitted && !fullName.trim() ? 'Chưa nhập họ tên' : undefined
  const passwordErrors = validateNewPassword(password, confirmPassword)
  const passwordError = submitted ? passwordErrors.newPassword : undefined
  const confirmError = submitted ? passwordErrors.confirmPassword : undefined

  function handleCreateAccount(event: FormEvent) {
    event.preventDefault()
    setSubmitted(true)
    if (!token || !fullName.trim() || passwordErrors.newPassword || passwordErrors.confirmPassword) return
    createAccount.mutate({ token, full_name: fullName.trim(), password }, {
      // Tài khoản mới đã vào farm của lời mời; backend không trả token → đăng nhập với email điền sẵn
      onSuccess: () => {
        push('Đã tạo tài khoản, đăng nhập để tiếp tục')
        navigate(`/login?email=${encodeURIComponent(invitation.invited_email)}`)
      },
      // 409 lời mời đã dùng/hết hạn hoặc email đã có tài khoản, 404 farm đã xoá: backend trả message tiếng Việt
      onError: (err) => push(apiErrorMessage(err, t('Tạo tài khoản thất bại')), 'error'),
    })
  }

  function handleDecline() {
    if (!token) return
    decline.mutate(token, {
      onSuccess: () => push('Đã từ chối lời mời'),
      onError: (err) => push(apiErrorMessage(err, t('Từ chối thất bại')), 'error'),
    })
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card size="lg" className="w-full max-w-md">
        <p className="label-caption">{t('Lời mời tham gia trang trại')}</p>
        <h1 className="mt-1 text-2xl font-bold text-charcoal">{farm?.name ?? t('Trang trại')}</h1>
        <p className="mt-1 text-sm text-warmGray">{farm?.address}</p>

        <div className="mt-5 rounded-xl bg-warmGray/5 px-4 py-3 text-sm">
          <p><span className="text-warmGray">{t('Email được mời:')}</span> <span className="font-semibold text-charcoal">{invitation.invited_email}</span></p>
          <p className="mt-1"><span className="text-warmGray">{t('Vai trò:')}</span> <span className="font-semibold text-charcoal">{INVITE_ROLE_LABEL[invitation.invited_role]}</span></p>
        </div>

        {isExpired ? (
          <p className="mt-5 rounded-xl bg-alertRed/10 px-4 py-3 text-sm font-medium text-alertRed">
            {invitation.status === 'ACCEPTED'
              ? t('Lời mời này đã được chấp nhận trước đó.')
              : invitation.status === 'DECLINED' ? t('Lời mời này đã bị từ chối trước đó.') : t('Lời mời này đã hết hạn trước đó.')}
          </p>
        ) : !userExists ? (
          <form onSubmit={handleCreateAccount} noValidate className="mt-5 flex flex-col gap-3">
            <p className="text-sm text-warmGray">{t('Email này chưa có tài khoản. Đặt họ tên và mật khẩu để tham gia trang trại.')}</p>
            <Input
              label="Họ và tên"
              required
              autoComplete="name"
              maxLength={FULL_NAME_MAX}
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              error={nameError}
            />
            <Input
              label="Mật khẩu"
              type="password"
              required
              autoComplete="new-password"
              placeholder={t('Ít nhất {{n}} ký tự', { n: PASSWORD_MIN_LENGTH })}
              maxLength={PASSWORD_MAX_LENGTH}
              value={password}
              onChange={e => setPassword(e.target.value)}
              error={passwordError}
            />
            <Input
              label="Nhập lại mật khẩu"
              type="password"
              required
              autoComplete="new-password"
              maxLength={PASSWORD_MAX_LENGTH}
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              error={confirmError}
            />
            <div className="flex gap-3">
              <Button type="button" variant="secondary" className="flex-1" loading={decline.isPending} onClick={handleDecline}>Từ chối</Button>
              <Button type="submit" className="flex-1" loading={createAccount.isPending}>Tạo tài khoản</Button>
            </div>
          </form>
        ) : !loggedInAsInvitedEmail ? (
          <Button className="mt-5 w-full" onClick={() => navigate(`/login?returnTo=${encodeURIComponent(`/invitations/${token}`)}`)}>
            Đăng nhập để chấp nhận
          </Button>
        ) : (
          <div className="mt-5 flex gap-3">
            <Button variant="secondary" className="flex-1" loading={decline.isPending} onClick={handleDecline}>Từ chối</Button>
            <Button className="flex-1" loading={accept.isPending} onClick={handleAccept}>Chấp nhận</Button>
          </div>
        )}
      </Card>
    </div>
  )
}
