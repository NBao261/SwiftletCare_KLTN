import { Button } from '@/components/ui'
import { useExpertDecisionRights } from '@/hooks/domain-expert/useExpertDecisionRights'
import { cn } from '@/lib/cn'
import { t } from '@/i18n'

interface TuningSaveBarProps {
  // Số ô đang khác bản đã lưu
  changedCount: number
  isSaving: boolean
  onSave: () => void
  onCancel: () => void
}

// Nút lưu riêng của mỗi khối tham số: sáng khi có thay đổi, xám khi chưa có gì để lưu
export default function TuningSaveBar({ changedCount, isSaving, onSave, onCancel }: TuningSaveBarProps) {
  const { canEditParameters, ownerNeedsExpert } = useExpertDecisionRights()
  if (!canEditParameters) return null

  const hasChanges = changedCount > 0
  return (
    // mt-auto: khung giãn cao bằng khung cạnh bên thì thanh Lưu vẫn nằm ở đáy
    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-warmGray/10 pt-4">
      <div className="min-w-0">
        <p className={cn('text-small', hasChanges ? 'font-semibold text-charcoal' : 'text-warmGray')}>
          {hasChanges ? t('{{n}} thay đổi chưa lưu', { n: changedCount }) : t('Chưa có thay đổi')}
        </p>
        {hasChanges && ownerNeedsExpert && <p className="text-small text-warmGray">{t('Áp dụng ngay, chuyên gia sẽ xem lại.')}</p>}
      </div>
      {/* Chưa có gì để lưu thì ẩn nút; ô nút giữ chiều cao của nút nên hiện nút lên không làm khung nhảy */}
      <div className="flex min-h-9 items-center gap-2 max-sm:min-h-11">
        {hasChanges && (
          <>
            <Button variant="secondary" size="sm" disabled={isSaving} onClick={onCancel}>{t('Huỷ')}</Button>
            <Button variant="accent" size="sm" loading={isSaving} onClick={onSave}>
              {ownerNeedsExpert ? t('Lưu và báo chuyên gia') : t('Lưu')}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
