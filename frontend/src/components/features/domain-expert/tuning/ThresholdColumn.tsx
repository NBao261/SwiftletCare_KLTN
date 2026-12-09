import { useState, useEffect } from 'react'
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react'
import ConfirmModal from '@/components/ui/ConfirmModal'
import { Button, LoadingSkeleton, SectionCard } from '@/components/ui'
import TuningStepperInput from './TuningStepperInput'
import { TuningRangeList } from './TuningRangeTip'
import TuningSaveBar from './TuningSaveBar'
import type { ExpertThresholds } from '@/types/expert.types'
import { intlLocale, t } from '@/i18n'
import { FACTORY_DEFAULT_THRESHOLDS } from '@/constants/thresholds'
import { THRESHOLD_LIMITS, validateThresholds } from '@/validations/common/threshold.validation'
import ErrorNotice from '@/components/ui/ErrorNotice'

interface Props {
  data: ExpertThresholds | undefined
  isLoading: boolean
  isSaving: boolean
  isResetting: boolean
  // Chỉ xem (farm có chuyên gia, Kỹ thuật viên): khoá ô nhập, ẩn nút lưu và khôi phục; nút (i) vẫn bấm được
  readOnly?: boolean
  onSave: (v: Partial<ExpertThresholds>) => void
  // Trả về true khi khôi phục được: ô đang sửa dở cũng về mặc định theo
  onReset: () => Promise<boolean> | undefined
}

// 7 ngưỡng của Zone; khoảng giá trị là khoảng đo cảm biến của backend (THRESHOLD_LIMITS), không tự chọn
const FIELDS: Array<{ key: keyof ExpertThresholds; label: string; subLabel?: string; step: number; decimals: number }> = [
  { key: 'temp_min', label: 'Nhiệt độ tối thiểu', step: 0.5, decimals: 1 },
  { key: 'temp_max', label: 'Nhiệt độ tối đa', step: 0.5, decimals: 1 },
  { key: 'humidity_min', label: 'Độ ẩm tối thiểu', step: 0.5, decimals: 1 },
  { key: 'humidity_max', label: 'Độ ẩm tối đa', step: 0.5, decimals: 1 },
  { key: 'light_max', label: 'Ánh sáng tối đa', subLabel: 'Yến cần tối để làm tổ', step: 0.1, decimals: 1 },
  { key: 'nh3_max', label: 'Ngưỡng cảnh báo khí NH3', subLabel: 'Chỉ cảnh báo', step: 1, decimals: 0 },
  { key: 'co2_max', label: 'Ngưỡng cảnh báo khí CO2', subLabel: 'Chỉ cảnh báo', step: 50, decimals: 0 },
]

// Ngưỡng vi khí hậu và khí độc của Zone: kiểm cùng luật với backend trước khi lưu, khôi phục về mặc định của hệ thống
export default function ThresholdColumn({ data, isLoading, isSaving, isResetting, onSave, onReset, readOnly = false }: Props) {
  const [form, setForm] = useState<ExpertThresholds>(FACTORY_DEFAULT_THRESHOLDS)
  const [resetOpen, setResetOpen] = useState(false)
  // Đã bấm Lưu khi còn ô sai: hiện câu nhắc ngay trên nút Lưu
  const [saveAttempted, setSaveAttempted] = useState(false)

  // Khôi phục mặc định xong thì ô đang sửa dở về đúng số đang áp dụng, kể cả khi số đang áp dụng không đổi (đã là mặc định)
  const [resetCount, setResetCount] = useState(0)
  useEffect(() => { if (data) setForm(data) }, [data, resetCount])
  const handleReset = () => {
    void onReset()?.then(succeeded => {
      if (!succeeded) return
      setSaveAttempted(false)
      setResetCount(count => count + 1)
    })
  }

  const base = data ?? FACTORY_DEFAULT_THRESHOLDS
  // Số của Zone đang chọn chưa tải xong thì không có gì để lưu: lúc đó base là bộ mặc định, form có thể còn số của Zone trước
  const dirtyCount = !data ? 0 : FIELDS.filter(field => form[field.key] !== base[field.key]).length

  // Kiểm ngay khi gõ: ô sai có viền đỏ và câu lỗi dưới ô, không đợi bấm Lưu
  const errors = validateThresholds(form)
  const hasErrors = Object.keys(errors).length > 0

  const set = (key: keyof ExpertThresholds) => (v: number) => {
    setForm(f => ({ ...f, [key]: v }))
    setSaveAttempted(false)
  }

  const handleSave = () => {
    if (!data) return
    if (hasErrors) { setSaveAttempted(true); return }
    setSaveAttempted(false)
    onSave(form)
  }

  const handleCancel = () => { setForm(base); setSaveAttempted(false) }

  if (isLoading) return <LoadingSkeleton count={7} className="h-12 w-full" />

  if (readOnly) {
    return (
      <SectionCard title={t('Ngưỡng môi trường')} description={t('Tiêu chuẩn vi khí hậu trong nhà yến')}>
        <dl className="divide-y divide-warmGray/10">
          {FIELDS.map(field => (
            <div key={field.key} className="flex items-center justify-between gap-3 py-2.5">
              <dt className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-tight text-charcoal">{t(field.label)}</p>
                {field.subLabel && <p className="mt-0.5 text-small italic text-warmGray">{t(field.subLabel)}</p>}
              </dt>
              <dd className="shrink-0 text-sm font-semibold tabular-nums text-charcoal">
                {base[field.key].toLocaleString(intlLocale(), { minimumFractionDigits: field.decimals, maximumFractionDigits: field.decimals })} {t(THRESHOLD_LIMITS[field.key].unit)}
              </dd>
            </div>
          ))}
        </dl>
      </SectionCard>
    )
  }

  return (
    <>
      <SectionCard
        title={t('Ngưỡng môi trường')}
        description={t('Tiêu chuẩn vi khí hậu trong nhà yến')}
        help={<TuningRangeList hints={FIELDS.map(field => {
          const limit = THRESHOLD_LIMITS[field.key]
          return { label: t(field.label), range: `Phạm vi: ${limit.min}–${limit.max} ${t(limit.unit)}` }
        })} />}
        action={!readOnly && (
          <Button variant="icon" size="sm" onClick={() => setResetOpen(true)} aria-label={t('Khôi phục mặc định')} title={t('Khôi phục mặc định')}>
            <ArrowCounterClockwiseIcon size={16} weight="bold" />
          </Button>
        )}
      >
        <fieldset disabled={isSaving || readOnly} className="divide-y divide-warmGray/10">
          {FIELDS.map(field => {
            const limit = THRESHOLD_LIMITS[field.key]
            return (
              <TuningStepperInput key={field.key} label={t(field.label)} subLabel={field.subLabel} value={form[field.key]} onChange={set(field.key)}
                min={limit.min} max={limit.max} step={field.step} decimals={field.decimals} unit={limit.unit} error={errors[field.key]} />
            )
          })}
        </fieldset>

        {saveAttempted && hasErrors && <ErrorNotice>{t('Sửa các ô báo lỗi rồi lưu lại')}</ErrorNotice>}
        {!readOnly && <TuningSaveBar changedCount={dirtyCount} isSaving={isSaving} onSave={handleSave} onCancel={handleCancel} />}
      </SectionCard>

      <ConfirmModal
        open={resetOpen}
        title={t('Khôi phục ngưỡng mặc định?')}
        description={t('Ngưỡng của Zone sẽ về mặc định hệ thống do Quản trị viên đặt. Không hoàn tác được.')}
        confirmLabel={t('Xác nhận khôi phục')}
        danger
        loading={isResetting}
        onConfirm={() => { handleReset(); setResetOpen(false) }}
        onCancel={() => setResetOpen(false)}
      />
    </>
  )
}
