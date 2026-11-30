import { CaretRightIcon, TrashIcon } from '@phosphor-icons/react'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/i18n'
import { notificationTarget } from '@/constants/notificationTargets'
import { useAuthStore } from '@/stores/authStore'
import type { AppNotification } from '@/types'

interface NotificationRowProps {
  notification: AppNotification
  onOpen: (notification: AppNotification) => void
  // Chỉ trang Thông báo truyền: nút xoá hiện ở thông báo đã đọc (máy chủ không xoá thông báo chưa đọc)
  onDelete?: (notification: AppNotification) => void
  deleteLabel?: string
}

// Một thông báo trong ứng dụng: chấm cam khi chưa đọc, mũi tên khi bấm sẽ mở trang liên quan
export default function NotificationRow({ notification, onOpen, onDelete, deleteLabel }: NotificationRowProps): JSX.Element {
  const role = useAuthStore(state => state.user?.role)
  const unread = !notification.read_at
  const hasTarget = notificationTarget(notification, role) !== null
  const canDelete = onDelete !== undefined && !unread

  const row = (
    <button
      type="button"
      onClick={() => onOpen(notification)}
      className={cn(
        'flex w-full min-w-0 items-start gap-3 p-3.5 text-left transition-colors',
        !canDelete && 'border-b',
        unread ? 'border-charcoal/10 bg-charcoal/5 hover:bg-charcoal/10' : 'border-charcoal/5 hover:bg-charcoal/5',
      )}
    >
      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', unread ? 'bg-safetyOrange' : 'bg-transparent')} />
      <span className="min-w-0 flex-1">
        <span className={cn('block whitespace-normal break-words text-sm', unread ? 'font-bold text-charcoal' : 'font-medium text-graphite')}>{notification.title}</span>
        <span className="mt-1 block whitespace-normal break-words text-xs text-graphite">{notification.body}</span>
        <span className="mt-1 block text-xs text-warmGray">{formatDateTime(notification.created_at)}</span>
      </span>
      {hasTarget && <CaretRightIcon size={16} className="mt-0.5 shrink-0 text-warmGray" aria-hidden />}
    </button>
  )
  if (!canDelete) return row

  // Nút xoá đứng cạnh hàng, không lồng trong nút mở thông báo
  return (
    <div className="flex items-stretch border-b border-charcoal/5">
      <div className="min-w-0 flex-1">{row}</div>
      <button
        type="button"
        onClick={() => onDelete(notification)}
        aria-label={deleteLabel}
        title={deleteLabel}
        className="flex w-11 shrink-0 items-center justify-center text-warmGray transition-colors hover:bg-alertRed/10 hover:text-alertRed"
      >
        <TrashIcon size={16} aria-hidden />
      </button>
    </div>
  )
}
