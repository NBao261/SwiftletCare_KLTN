import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaretRightIcon } from '@phosphor-icons/react'
import { useAlertsInfinite, usePendingAlertTotal } from '@/hooks/shared/useAlerts'
import { useMarkAllNotificationsRead, useNotificationUnreadCount } from '@/hooks/shared/useNotifications'
import NotificationInboxList from '@/components/common/NotificationInboxList'
import SeverityBadge from '@/components/common/SeverityBadge'
import StatusTabs from '@/components/common/StatusTabs'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useAuthStore } from '@/stores/authStore'
import { useToastStore } from '@/stores/toastStore'
import { canAccessPath } from '@/constants/roles'
import { formatDateTime } from '@/lib/i18n'
import { IconBell } from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import { localizeAlertTitle } from '@/lib/helpers'
import { useLanguageStore } from '@/stores/languageStore'
import { useTranslation } from '@/hooks/common/useTranslation'
import { shellDict } from '@/constants/shell.i18n'
import type { Alert } from '@/types'

const PAGE_SIZE = 10

type PopoverTab = 'alerts' | 'inbox'

// Popup chuông: tab Cảnh báo (bấm mở thẳng cảnh báo) và tab Thông báo (nơi duy nhất có đã đọc / chưa đọc); chân popup dẫn tới trang đầy đủ và cài đặt
// `sidebar`: chuông ở chân sidebar desktop, bảng neo theo chân sidebar (relative) mở sang phải
export default function NotificationPopover({ placement = 'header' }: { placement?: 'header' | 'sidebar' }) {
  const { t, ago } = useTranslation(shellDict)
  const lang = useLanguageStore(state => state.lang)
  const [open, setOpen] = useState(false)
  // Role không vào được /alerts (Domain Expert) chỉ có tab Thông báo và không gọi GET /alerts
  const showAlerts = canAccessPath(useAuthStore(s => s.user?.role), '/alerts')
  const [tab, setTab] = useState<PopoverTab>(showAlerts ? 'alerts' : 'inbox')
  const inboxUnreadCount = useNotificationUnreadCount()
  const containerRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const push = useToastStore(s => s.push)
  const apiErrorMessage = useApiErrorMessage()
  const markAllRead = useMarkAllNotificationsRead()
  const alertPendingCount = usePendingAlertTotal() ?? 0
  // Badge chuông = cảnh báo chờ xác nhận + thông báo trong ứng dụng chưa đọc
  const badgeCount = alertPendingCount + inboxUnreadCount
  const alertsOpen = open && showAlerts && tab === 'alerts'
  const all = useAlertsInfinite(PAGE_SIZE, undefined, alertsOpen)
  // Cảnh báo chờ xác nhận luôn đứng đầu: tải riêng danh sách ACTIVE, hết trang mới tải tiếp danh sách chung
  const pendingOnly = useAlertsInfinite(PAGE_SIZE, 'ACTIVE', alertsOpen)
  const isLoading = all.isLoading || pendingOnly.isLoading
  const pager = pendingOnly.hasNextPage ? pendingOnly : all
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pager

  // Gộp các trang bỏ trùng rồi tách 2 nhóm: chờ xác nhận (mới nhất trước) và đã xác nhận, đã xử lý
  const pendingData = pendingOnly.data
  const allData = all.data
  const { pending, handled } = useMemo(() => {
    const byId = new Map<string, Alert>()
    for (const data of [pendingData, allData]) for (const page of data?.pages ?? []) for (const alert of page.data) byId.set(alert._id, alert)
    const list = [...byId.values()].sort((left, right) => right.created_at.localeCompare(left.created_at))
    return { pending: list.filter(alert => alert.status === 'ACTIVE'), handled: list.filter(alert => alert.status !== 'ACTIVE') }
  }, [pendingData, allData])

  function closePopover() {
    setOpen(false)
  }

  // Bấm một cảnh báo: sang trang Cảnh báo, cuộn tới đúng dòng qua highlight
  function openAlertPage(alert: Alert) {
    closePopover()
    navigate(`/alerts?highlight=${alert._id}`)
  }

  function goTo(path: string) {
    closePopover()
    navigate(path)
  }

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // Cuộn gần đáy danh sách thì tải trang kế tiếp
  useEffect(() => {
    const root = listRef.current
    const sentinel = sentinelRef.current
    if (!open || tab !== 'alerts' || !root || !sentinel || !hasNextPage) return
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage()
      },
      { root, rootMargin: '0px 0px 80px 0px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [open, tab, hasNextPage, isFetchingNextPage, fetchNextPage])

  const toolbarLinkClass = 'shrink-0 text-xs text-warmGray underline transition-colors hover:text-charcoal disabled:opacity-50'

  return (
    <div ref={containerRef} className={placement === 'sidebar' ? undefined : 'relative'}>
      <button
        onClick={() => (open ? closePopover() : setOpen(true))}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-charcoal transition-colors',
          placement === 'sidebar' ? 'hover:bg-warmGray/10' : 'hover:bg-white hover:shadow-icon',
          open && (placement === 'sidebar' ? 'bg-warmGray/10' : 'bg-white shadow-icon'),
        )}
        aria-label={badgeCount > 0 ? t('notif.ariaUnread', { count: badgeCount }) : t('notif.title')}
      >
        <IconBell />
        {badgeCount > 0 && (
          // Huy hiệu ngồi trên viền góc trên phải của vòng tròn, không đè lên chuông
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-alertRed px-1 text-small font-bold leading-none text-white ring-2 ring-white">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          onWheel={e => e.stopPropagation()}
          className={cn(
            'absolute z-30 flex w-[360px] animate-fade-in flex-col overflow-hidden rounded-2xl border border-warmGray/15 bg-white shadow-popover',
            placement === 'sidebar' ? 'bottom-3 left-full ml-3' : 'right-0 mt-2',
          )}
        >
          {/* Đầu: hai tab, hoặc tiêu đề khi role chỉ có hộp thông báo; không lặp chữ "Thông báo" ở hai chỗ */}
          <div className="shrink-0 border-b border-charcoal/10 px-3 py-2.5">
            {showAlerts ? (
              <StatusTabs
                fullWidth
                ariaLabel={t('notif.tabsAria')}
                value={tab}
                onChange={setTab}
                tabs={[
                  { id: 'alerts', label: t('notif.tabAlerts'), badge: alertPendingCount },
                  { id: 'inbox', label: t('notif.tabInbox'), badge: inboxUnreadCount },
                ]}
              />
            ) : (
              <span className="px-1 text-base font-bold text-charcoal">{t('notif.title')}</span>
            )}
          </div>

          {/* Dòng công cụ: tóm tắt bên trái, thao tác của tab bên phải */}
          {tab === 'alerts' && (
            <div className="flex shrink-0 items-center border-b border-charcoal/10 px-4 py-2">
              <span className="text-xs text-warmGray">{alertPendingCount > 0 ? t('notif.pendingCount', { count: alertPendingCount }) : t('notif.noPending')}</span>
            </div>
          )}
          {tab === 'inbox' && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-charcoal/10 px-4 py-2">
              <span className="text-xs text-warmGray">{inboxUnreadCount > 0 ? t('notif.unreadSummary', { count: inboxUnreadCount }) : t('notif.allRead')}</span>
              {inboxUnreadCount > 0 && (
                <button
                  type="button"
                  disabled={markAllRead.isPending}
                  onClick={() => markAllRead.mutate(undefined, { onError: error => push(apiErrorMessage(error, t('notif.markFailed')), 'error') })}
                  className={toolbarLinkClass}
                >
                  {t('notif.markAllRead')}
                </button>
              )}
            </div>
          )}

          {tab === 'inbox' ? <NotificationInboxList onNavigate={closePopover} /> : (
            <div ref={listRef} className="max-h-[380px] overflow-y-auto [scrollbar-color:theme(colors.gray.300)_transparent] [scrollbar-width:thin]">
              {isLoading && <p className="px-4 py-8 text-center text-sm text-warmGray">{t('notif.loading')}</p>}
              {!isLoading && pending.length + handled.length === 0 && <p className="px-4 py-8 text-center text-sm text-warmGray">{t('notif.empty')}</p>}
              {!isLoading && pending.length + handled.length > 0 && (
                <>
                  {/* Chờ xác nhận ở trên: nền trắng, chữ đậm, mức độ và giờ */}
                  {pending.map(alert => (
                    <button
                      key={alert._id}
                      type="button"
                      onClick={() => openAlertPage(alert)}
                      className="flex w-full items-start gap-3 border-b border-charcoal/10 p-3.5 text-left transition-colors hover:bg-warmGray/5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold leading-snug text-charcoal">{localizeAlertTitle(alert, lang)}</span>
                        <span className="mt-1 line-clamp-2 break-words text-xs text-graphite">{alert.message}</span>
                        <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-warmGray">
                          <SeverityBadge severity={alert.severity} />
                          <span title={formatDateTime(alert.created_at)}>{ago(alert.created_at)}</span>
                        </span>
                      </span>
                      <CaretRightIcon size={16} className="mt-0.5 shrink-0 text-warmGray" aria-hidden />
                    </button>
                  ))}
                  {/* Ngăn hai phần bằng một dòng chữ cùng kiểu dòng công cụ ở trên */}
                  {handled.length > 0 && (
                    <p className="border-b border-charcoal/10 px-4 py-2 text-xs text-warmGray">{t('notif.sectionDone')}</p>
                  )}
                  {/* Đã xác nhận, đã xử lý: hai dòng gọn, mờ; rê chuột hoặc chọn bằng bàn phím thì rõ lại */}
                  {handled.map(alert => (
                    <button
                      key={alert._id}
                      type="button"
                      onClick={() => openAlertPage(alert)}
                      className="flex w-full items-center gap-3 border-b border-charcoal/5 px-4 py-2.5 text-left opacity-60 transition hover:bg-warmGray/5 hover:opacity-100 focus-visible:opacity-100"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-graphite">{localizeAlertTitle(alert, lang)}</span>
                        <span className="mt-0.5 block truncate text-xs text-warmGray">
                          {t(`status.${alert.status}`)} · <span title={formatDateTime(alert.created_at)}>{ago(alert.created_at)}</span>
                        </span>
                      </span>
                      <CaretRightIcon size={14} className="shrink-0 text-warmGray" aria-hidden />
                    </button>
                  ))}
                </>
              )}
              <div ref={sentinelRef} aria-hidden="true" />
              {isFetchingNextPage && <p className="px-4 py-3 text-center text-xs text-warmGray">{t('notif.loadingMore')}</p>}
            </div>
          )}

          {/* Chân: nơi đọc đầy đủ của tab đang mở, và cài đặt kênh nhận */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-charcoal/10 px-4 py-2.5">
            <button type="button" onClick={() => goTo('/settings?tab=notifications')} className={toolbarLinkClass}>
              {t('notif.settings')}
            </button>
            <button
              type="button"
              onClick={() => goTo(tab === 'alerts' ? '/alerts' : '/notifications')}
              className="text-xs font-bold text-charcoal transition-colors hover:text-charcoal/70"
            >
              {tab === 'alerts' ? t('notif.viewAllAlerts') : t('notif.viewAll')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
