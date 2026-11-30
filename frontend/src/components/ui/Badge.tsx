import { HTMLAttributes } from 'react'
import { cn } from '@/lib/cn'
import { tr, trChildren } from '@/i18n'

// Badge trạng thái, chỉ dùng màu trong bảng màu chuẩn
export type BadgeTone = 'positive' | 'warning' | 'critical' | 'neutral' | 'info'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
}

const TONE_CLASS: Record<BadgeTone, string> = {
  positive: 'bg-accent-600 text-charcoal',
  warning:  'bg-climateOrange/15 text-climateOrange',
  critical: 'bg-alertRed/15 text-alertRed',
  neutral:  'bg-warmGray/15 text-warmGray',
  info:     'bg-graphite/10 text-graphite',
}

// Nhãn chỉ có chữ thì không vượt quá ô chứa nó: nhãn dài (thường là bản EN) cắt gọn, rê chuột thấy đủ
export function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  const text = typeof children === 'string' ? tr(children) : undefined
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        TONE_CLASS[tone],
        className,
      )}
      title={text}
      {...props}
    >
      {text !== undefined ? <span className="truncate">{text}</span> : trChildren(children)}
    </span>
  )
}
