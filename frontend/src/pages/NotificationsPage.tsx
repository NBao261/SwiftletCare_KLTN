import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { CheckIcon, TrashIcon } from '@phosphor-icons/react'
import NotificationRow from '@/components/common/NotificationRow'
import StatusTabs from '@/components/common/StatusTabs'
import { Button, ConfirmModal, EmptyState, LoadingSkeleton, SectionCard } from '@/components/ui'
import { shellDict } from '@/constants/shell.i18n'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import {
  useDeleteNotification, useDeleteReadNotifications, useMarkAllNotificationsRead, useNotificationsInfinite,
} from '@/hooks/shared/useNotifications'
import { useOpenNotification, type NotificationTab } from '@/hooks/shared/useOpenNotification'
import { useToastStore } from '@/stores/toastStore'
import LoadError from '@/components/ui/LoadError'

const PAGE_SIZE = 20

// Trang Thông báo của mọi vai trò: toàn bộ thông báo trong ứng dụng, lọc chưa đọc; mở từ chân popup chuông
export default function NotificationsPage(): JSX.Element {
  const { t } = useTranslation(shellDict)
  // Quay lại từ trang đã mở bằng thông báo: về đúng tab đang xem lúc đó
  const location = useLocation()
  const [tab, setTab] = useState<NotificationTab>((location.state as { tab?: NotificationTab } | null)?.tab ?? 'all')
  const inbox = useNotificationsInfinite(PAGE_SIZE, true, tab === 'unread')
  const markAllRead = useMarkAllNotificationsRead()
  const deleteOne = useDeleteNotification()
  const deleteRead = useDeleteReadNotifications()
  const [confirmDeleteRead, setConfirmDeleteRead] = useState(false)
  const open = useOpenNotification(undefined, tab)
  const push = useToastStore(state => state.push)
  const apiErrorMessage = useApiErrorMessage()
  const notifications = inbox.data?.pages.flatMap(page => page.data) ?? []
  const unreadCount = inbox.data?.pages[0]?.meta?.unreadCount ?? 0
  // Thông báo đã đọc còn trong hộp: tổng của tab Tất cả trừ số chưa đọc
  const readCount = tab === 'all' ? (inbox.data?.pages[0]?.meta?.total ?? 0) - unreadCount : 0
  const onDeleteFailed = (error: unknown) => push(apiErrorMessage(error, t('notifPage.deleteFailed')), 'error')

  function removeReadNotifications(): void {
    deleteRead.mutate(undefined, {
      onSuccess: () => setConfirmDeleteRead(false),
      onError: onDeleteFailed,
    })
  }

  let body = (
    <div className="overflow-hidden rounded-2xl border border-warmGray/15">
      {notifications.map(notification => (
        <NotificationRow
          key={notification._id}
          notification={notification}
          onOpen={open}
          onDelete={item => deleteOne.mutate(item._id, { onError: onDeleteFailed })}
          deleteLabel={t('notifPage.delete')}
        />
      ))}
    </div>
  )
  if (inbox.isLoading) body = <LoadingSkeleton count={4} className="h-16 w-full" />
  if (inbox.isError) {
    body = (
      <LoadError title={t('notif.loadFailed')} error={inbox.error} onRetry={() => void inbox.refetch()} />
    )
  }
  if (!inbox.isLoading && !inbox.isError && notifications.length === 0) {
    body = <EmptyState title={t(tab === 'unread' ? 'notifPage.emptyUnread' : 'notif.inboxEmpty')} />
  }

  return (
    <div className="flex w-full flex-1 flex-col gap-5">
      <SectionCard
        className="flex-1"
        description={t('notifPage.subtitle')}
        action={(unreadCount > 0 || readCount > 0) && (
          <div className="flex flex-wrap gap-2">
            {readCount > 0 && (
              <Button variant="secondary" size="sm" onClick={() => setConfirmDeleteRead(true)}>
                <TrashIcon size={14} />
                {t('notifPage.deleteRead')}
              </Button>
            )}
            {unreadCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                loading={markAllRead.isPending}
                onClick={() => markAllRead.mutate(undefined, { onError: error => push(apiErrorMessage(error, t('notif.markFailed')), 'error') })}
              >
                <CheckIcon size={14} weight="bold" />
                {t('notif.markAllRead')}
              </Button>
            )}
          </div>
        )}
      >
        <StatusTabs
          variant="underline"
          ariaLabel={t('notifPage.tabsAria')}
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: t('notifPage.tabAll') },
            { id: 'unread', label: t('notifPage.tabUnread'), badge: unreadCount },
          ]}
        />
        {body}
        {inbox.hasNextPage && (
          <Button variant="secondary" size="sm" className="self-center" loading={inbox.isFetchingNextPage} onClick={() => void inbox.fetchNextPage()}>
            {t('notif.loadMore')}
          </Button>
        )}
      </SectionCard>
      <ConfirmModal
        open={confirmDeleteRead}
        title={t('notifPage.deleteReadTitle')}
        description={t('notifPage.deleteReadDesc', { count: readCount })}
        confirmLabel={t('notifPage.deleteRead')}
        danger
        loading={deleteRead.isPending}
        onConfirm={removeReadNotifications}
        onCancel={() => setConfirmDeleteRead(false)}
      />
    </div>
  )
}
