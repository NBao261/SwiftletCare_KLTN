import { type CSSProperties, ReactNode, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/Button'
import { useVisibleViewport } from '@/components/ui/useVisibleViewport'

interface DrawerProps {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  // 'bottom': bảng mở từ đáy màn (VD menu "Thêm" của dock điện thoại)
  side?: 'right' | 'bottom'
  // 'lg': khung chi tiết rộng 620 px như khung Kiểm chứng cảnh báo
  size?: 'md' | 'lg'
  // Đầu khung nhiều dòng (tên, nhãn, dòng phụ) thay cho tiêu đề một dòng; title vẫn làm nhãn đọc màn hình
  header?: ReactNode
  // Thanh nút luôn nằm dưới đáy, không phải cuộn mới thấy
  footer?: ReactNode
}

const PANEL_CLASS = {
  right: 'fixed inset-y-0 right-0 z-50 w-full animate-slide-in-right',
  bottom: 'fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] rounded-t-3xl pb-[env(safe-area-inset-bottom)] animate-fade-in',
} as const

export function Drawer({ open, onClose, title, children, side = 'right', size = 'md', header, footer }: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  // Bàn phím điện thoại mở: khung co về phần nhìn thấy, thanh nút đáy nằm trên bàn phím
  const viewport = useVisibleViewport(open)
  let panelStyle: CSSProperties | undefined
  if (viewport && side === 'right') panelStyle = { top: viewport.top, height: viewport.height, bottom: 'auto' }
  if (viewport && side === 'bottom') panelStyle = { bottom: viewport.bottom, maxHeight: viewport.height * 0.8 }

  useEffect(() => {
    if (!open) return
    // Đóng thì trả focus về chỗ đã mở (nút bấm), người dùng bàn phím không bị lạc
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    panelRef.current?.focus()

    function handleKeyDown(e: KeyboardEvent) {
      const panel = panelRef.current
      if (!panel) return
      // Phím đã dùng cho menu, hoặc đang ở popup con mở bên trên khung, thì để popup đó xử lý
      const activeDialog = document.activeElement?.closest('[role="dialog"]')
      if (e.defaultPrevented || (activeDialog && activeDialog !== panel)) return
      if (e.key === 'Escape') { onCloseRef.current(); return }
      if (e.key !== 'Tab') return
      const focusable = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input:not([disabled]), select, [tabindex]:not([tabindex="-1"])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      opener?.focus()
    }
  }, [open])

  if (!open) return null
  // Portal ra body: <main> của AppShell là stacking context z-10 nên drawer vẽ bên trong sẽ nằm dưới header z-20
  return createPortal(
    <>
      {/* Lớp nền mờ */}
      <div 
        className="fixed inset-0 z-40 bg-charcoal/30 backdrop-blur-sm transition-opacity duration-300"
        onClick={onClose}
      />
      {/* Khung Drawer trượt từ phải ra */}
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={panelStyle}
        className={`${PANEL_CLASS[side]} ${side === 'right' ? (size === 'lg' ? 'max-w-[620px]' : 'max-w-md') : ''} flex flex-col bg-white shadow-2xl outline-none`}
      >
        <div className={header ? 'flex shrink-0 items-start justify-between gap-4 border-b border-warmGray/10 px-6 pb-4 pt-5' : 'flex h-16 shrink-0 items-center justify-between gap-3 border-b border-warmGray/10 px-6'}>
          {header && <div className="min-w-0 flex-1">{header}</div>}
          {/* Thanh tiêu đề cao cố định: tên dài tối đa 2 dòng rồi cắt, rê chuột xem đủ */}
          {!header && title && <h2 title={typeof title === 'string' ? title : undefined} className="line-clamp-2 min-w-0 break-words text-lg font-bold text-charcoal">{title}</h2>}
          <Button variant="icon" size="sm" onClick={onClose} aria-label="Đóng">
            <CloseIcon />
          </Button>
        </div>
        <div className={side === 'bottom' ? 'flex flex-col overflow-y-auto px-3 py-3' : 'flex-1 flex flex-col overflow-hidden px-6 py-5'}>
          {children}
        </div>
        {footer && <div className="shrink-0 border-t border-warmGray/15 bg-white px-6 py-4">{footer}</div>}
      </div>
    </>,
    document.body,
  )
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M12 4L4 12M4 4L12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
