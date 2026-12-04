import { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { tr } from '@/i18n'

interface FilterChipProps {
  active: boolean
  label: ReactNode
  onClick: () => void
  size?: 'sm' | 'lg'
  // Đè kiểu riêng của một trang (VD rê chuột tô đen)
  className?: string
}

const SIZE_CLASS: Record<NonNullable<FilterChipProps['size']>, string> = {
  sm: 'px-3.5 py-[9px] text-small max-sm:py-[13px]',
  lg: 'px-5 py-3 text-sm',
}

// Chip lọc dạng pill: VD hàng lọc, chọn nguyên nhân trong popup xác nhận cảnh báo
export default function FilterChip({ active, label, onClick, size = 'sm', className }: FilterChipProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      // Chữ dài (VD tên nhà, Zone) không kéo chip quá khung chứa: cắt "…", rê chuột xem đủ
      title={typeof label === 'string' ? tr(label) : undefined}
      className={cn(
        'max-w-full truncate rounded-full font-semibold transition-colors',
        SIZE_CLASS[size],
        // Đang chọn: pill trắng viền mảnh như SectionTabs, không tô đen (một nút tô đậm mỗi màn)
        active ? 'bg-white text-charcoal shadow-card ring-1 ring-warmGray/25' : 'bg-warmGray/10 text-warmGray hover:bg-warmGray/20 hover:text-charcoal',
        className,
      )}
    >
      {tr(label)}
    </button>
  )
}
