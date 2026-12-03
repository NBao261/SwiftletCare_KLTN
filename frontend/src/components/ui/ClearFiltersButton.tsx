import { Button } from '@/components/ui/Button'
import { IconX } from '@/components/ui/icons'
import { cn } from '@/lib/cn'

// Nút "Huỷ lọc" một kiểu cho mọi trang (FE_Design "Lọc + tìm"): nền đỏ nhạt, chữ đỏ, kèm số ô lọc đang bật, cao bằng ô lọc
// Trang tự quyết khi nào hiện và tự đặt lại state
export default function ClearFiltersButton({ onClick, label = 'Huỷ lọc', count, className }: {
  onClick: () => void
  label?: string
  count?: number
  className?: string
}) {
  return (
    <Button
      variant="secondary"
      size="sm"
      className={cn('border-red-500/20 bg-red-500/10 px-3.5 text-xs font-medium text-red-600 hover:bg-red-500/15', className)}
      onClick={onClick}
    >
      <IconX width={14} height={14} />
      {label}
      {count !== undefined && count > 0 && <span className="tabular-nums">{count}</span>}
    </Button>
  )
}
