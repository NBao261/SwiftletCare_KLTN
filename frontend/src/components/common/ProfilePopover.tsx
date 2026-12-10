import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogOut, ShieldCheck, UserCog } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useAuth } from '@/hooks/auth/useAuth'
import { cn } from '@/lib/cn'
import { useTranslation } from '@/hooks/common/useTranslation'
import { shellDict } from '@/constants/shell.i18n'
import Avatar from '@/components/ui/Avatar'
import LanguageToggle from '@/components/common/LanguageToggle'
import { ROLE_LABEL } from '@/constants/roles'

// Popup tài khoản khi bấm avatar; `sidebar`: thẻ tên + vai trò ở chân sidebar desktop, menu neo theo chân sidebar (relative) mở sang phải
export default function ProfilePopover({ placement = 'header' }: { placement?: 'header' | 'sidebar' }) {
  const { t } = useTranslation(shellDict)
  const user = useAuthStore(s => s.user)
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onClick(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) return null

  function goTo(path: string) {
    setOpen(false)
    navigate(path)
  }

  return (
    <div ref={containerRef} className={placement === 'sidebar' ? 'flex min-w-0 flex-1' : 'relative'}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('profile.ariaUser', { name: user.full_name })}
        className={placement === 'sidebar' ? cn(
          'flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl p-1.5 text-left transition-colors hover:bg-warmGray/10',
          open && 'bg-warmGray/10',
        ) : cn(
          // Từ md: nhãn vai trò cạnh avatar để biết đang dùng tài khoản nào; điện thoại chỉ còn avatar, vai trò xem trong menu
          'inline-flex items-center gap-2 rounded-full transition-shadow md:bg-white md:pl-3.5',
          // Viền xám nhạt chỉ khi đóng: class md: đứng sau sẽ đè màu xanh chanh của trạng thái đang mở
          open ? 'ring-2 ring-limeMist ring-offset-2 ring-offset-stone' : 'hover:ring-2 hover:ring-charcoal/15 md:ring-1 md:ring-warmGray/15 md:hover:ring-2 md:hover:ring-charcoal/15',
        )}
      >
        {placement === 'sidebar' ? (
          <>
            <Avatar name={user.full_name} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-charcoal">{user.full_name}</span>
              <span className="block truncate text-small text-warmGray">{ROLE_LABEL[user.role]}</span>
            </span>
          </>
        ) : (
          <>
            <span className="hidden whitespace-nowrap text-small font-semibold text-graphite md:inline">{ROLE_LABEL[user.role]}</span>
            <Avatar name={user.full_name} />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={t('profile.aria')}
          className={cn(
            'absolute z-30 w-[260px] animate-fade-in overflow-hidden rounded-2xl border border-warmGray/15 bg-white shadow-popover',
            placement === 'sidebar' ? 'bottom-3 left-full ml-3' : 'right-0 mt-2',
          )}
        >
          <div className="flex items-center gap-3 border-b border-gray-200 p-4">
            <Avatar name={user.full_name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-charcoal">{user.full_name}</p>
              <p className="truncate text-small text-warmGray">{user.email}</p>
              <p className="truncate text-small text-warmGray">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>

          {/* Điện thoại: công tắc VI/EN rời header vào đây (SH-05) */}
          <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-2.5 sm:hidden">
            <span className="text-sm font-medium text-charcoal">{t('lang.label')}</span>
            <LanguageToggle />
          </div>

          <div className="space-y-0.5 p-1.5">
            <MenuItem icon={<UserCog width={16} height={16} />} label={t('profile.accountSettings')} onClick={() => goTo('/settings')} />
            <MenuItem icon={<ShieldCheck width={16} height={16} />} label={t('profile.privacy')} onClick={() => goTo('/settings?tab=privacy')} />
          </div>

          <div className="border-t border-gray-200 p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); logout.mutate() }}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 max-sm:min-h-11 text-left text-sm font-medium text-safetyOrange transition-colors hover:bg-safetyOrange/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <LogOut width={16} height={16} />
              {t('logout.action')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function MenuItem({ icon, label, onClick }: {
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 max-sm:min-h-11 text-left text-sm font-medium text-charcoal transition-colors hover:bg-charcoal/5"
    >
      <span className="text-warmGray">{icon}</span>
      <span className="flex-1">{label}</span>
    </button>
  )
}
