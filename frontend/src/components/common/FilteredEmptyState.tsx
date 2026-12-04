import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import TableEmptyState from '@/components/common/TableEmptyState'
import { t } from '@/i18n'

interface FilteredEmptyStateProps {
  title: string
  description?: string
  // Đang lọc thì truyền vào: hiện nút "Xem tất cả" bỏ lọc, để không ai tưởng mất dữ liệu
  onShowAll?: () => void
}

// Danh sách trống: hình minh hoạ chuẩn trong khung viền đứt (như trang Cảnh báo), kèm nút bỏ lọc khi đang lọc
export default function FilteredEmptyState({ title, description, onShowAll }: FilteredEmptyStateProps): JSX.Element {
  return (
    // Đệm trên dày hơn 40px vì vòng tròn minh hoạ tràn lên trên khung hình 40px
    <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-warmGray/30 px-6 pb-10 pt-20">
      <TableEmptyState title={title} description={description} />
      {onShowAll && (
        <Button variant="secondary" size="sm" onClick={onShowAll} className="hover:border-charcoal hover:bg-charcoal hover:text-white">
          {t('Xem tất cả')}
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  )
}
