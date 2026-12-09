// Ô số kiểu -/+ có min/max và đơn vị; số ở giữa gõ thẳng được
import { useId } from 'react'
import { cn } from '@/lib/cn'
import { intlLocale, t } from '@/i18n'
import StepperValueInput from './StepperValueInput'
import FieldError from '@/components/ui/FieldError'

interface Props {
  label: string
  subLabel?: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  decimals?: number
  unit: string
  highlighted?: boolean // true khi vừa áp dụng gợi ý AI
  // Giá trị sai luật (VD tối thiểu vượt tối đa): viền đỏ và câu lỗi ngay dưới ô, không đợi bấm Lưu
  error?: string
  // Chỉ xem: hàng nhãn và giá trị, không có nút -/+ hay ô nhập
  readOnly?: boolean
}

export default function TuningStepperInput({
  label, subLabel, value, onChange, min, max,
  step = 1, decimals = 0, unit, highlighted, error, readOnly = false,
}: Props) {
  const errorId = `${useId()}-error`
  const clamp = (v: number) => {
    const rounded = Math.round(v * 10 ** decimals) / 10 ** decimals
    if (min !== undefined && rounded < min) return min
    if (max !== undefined && rounded > max) return max
    return rounded
  }

  const decrement = () => onChange(clamp(value - step))
  const increment = () => onChange(clamp(value + step))

  const atMin = min !== undefined && value <= min
  const atMax = max !== undefined && value >= max

  if (readOnly) {
    return (
      <div className="flex items-center justify-between gap-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-tight text-charcoal">{label}</p>
          {subLabel && <p className="mt-0.5 text-small italic text-warmGray">{t(subLabel)}</p>}
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums text-charcoal">
          {value.toLocaleString(intlLocale(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} {t(unit)}
        </p>
      </div>
    )
  }

  return (
    <div className={cn('py-2.5 transition-colors duration-300', highlighted && '-mx-2 rounded-lg bg-accent-50 px-2')}>
    <div className="flex items-center justify-between gap-3">
      {/* "Phạm vi · Mặc định" ở nút (i) đầu khối (TuningRangeTip), ô chỉ còn nhãn và dòng phụ */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium leading-tight text-charcoal">{label}</p>
        {subLabel && <p className="mt-0.5 text-small italic text-warmGray">{t(subLabel)}</p>}
      </div>

      {/* Stepper control */}
      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={decrement}
          disabled={atMin}
          aria-label={t('Giảm {{label}}', { label })}
          className={cn(
            'h-9 w-9 max-sm:h-11 max-sm:w-11 rounded-lg text-base font-bold transition-colors duration-100 select-none',
            atMin
              ? 'bg-neutral-100 text-neutral-300 cursor-not-allowed'
              : 'bg-neutral-100 text-[#27231F] hover:bg-neutral-200 active:scale-95',
          )}
        >
          −
        </button>

        <StepperValueInput
          value={value}
          onChange={onChange}
          clamp={clamp}
          decimals={decimals}
          label={label}
          unit={unit}
          invalid={Boolean(error)}
          errorId={errorId}
          className={cn(
            'w-28 px-2 py-1 rounded-lg border text-sm font-semibold text-[#27231F] transition-colors duration-300',
            error ? 'border-alertRed bg-alertRed/5' : highlighted ? 'border-[#B5D32C] bg-[#ECFFA9]' : 'border-neutral-200 bg-neutral-50',
          )}
        />

        <button
          type="button"
          onClick={increment}
          disabled={atMax}
          aria-label={t('Tăng {{label}}', { label })}
          className={cn(
            'h-9 w-9 max-sm:h-11 max-sm:w-11 rounded-lg text-base font-bold transition-colors duration-100 select-none',
            atMax
              ? 'bg-neutral-100 text-neutral-300 cursor-not-allowed'
              : 'bg-neutral-100 text-[#27231F] hover:bg-neutral-200 active:scale-95',
          )}
        >
          +
        </button>
      </div>
    </div>
    {error && <FieldError id={errorId} className="mt-1.5">{error}</FieldError>}
    </div>
  )
}
