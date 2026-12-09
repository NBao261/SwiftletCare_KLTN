import { useState, useEffect } from 'react'
import { LoadingSkeleton, SectionCard, Toggle } from '@/components/ui'
import InfoTip from '@/components/ui/InfoTip'
import { DEFAULT_FUZZY_TUNING } from '@/constants/thresholds'
import { t } from '@/i18n'
import { FUZZY_TUNING_LIMITS } from '@/validations/common/fuzzyTuning.validation'
import FuzzySuggestionBox, { type SuggestionAction } from '@/components/features/domain-expert/tuning/FuzzySuggestionBox'
import { TuningRangeList } from './TuningRangeTip'
import TuningStepperInput from './TuningStepperInput'
import TuningSaveBar from './TuningSaveBar'
import type { ExpertFuzzyTuning, FuzzySuggestionResponse } from '@/types/expert.types'

interface Props {
  data: ExpertFuzzyTuning | undefined
  isLoading: boolean
  isSaving: boolean
  // Chỉ xem (Farm Owner, Kỹ thuật viên): hiện số đang áp dụng, không có ô nhập, nút lưu và khôi phục; nút (i) vẫn bấm được
  readOnly?: boolean
  onSave: (changed: Partial<ExpertFuzzyTuning>) => void
  suggestion?: FuzzySuggestionResponse
  isSuggestionLoading?: boolean
  suggestionAction?: SuggestionAction
  // Kỹ thuật viên không đọc gợi ý hệ số (backend 403) nên ẩn hẳn khung
  showSuggestion?: boolean
}

type NumericKey = Exclude<keyof ExpertFuzzyTuning, 'fuzzy_input_filter'>

// 4 hệ số số học của bộ điều khiển mờ; khoảng giá trị lấy từ luật dùng chung với backend
const ROWS: Array<{ key: NumericKey; label: string; step: number; decimals: number }> = [
  { key: 'fuzzy_humidity_band', label: 'Dải biên độ ẩm', step: 0.5, decimals: 1 },
  { key: 'fuzzy_temp_band', label: 'Dải biên nhiệt độ', step: 0.5, decimals: 1 },
  { key: 'fuzzy_fan_dry_level', label: 'Mức quạt khử ẩm', step: 5, decimals: 0 },
  { key: 'fuzzy_window_sec', label: 'Chu kỳ điều khiển', step: 10, decimals: 0 },
]

// Hệ số mờ của Zone và gợi ý từ dữ liệu; chỉ gửi hệ số đã đổi để lịch sử ghi đúng phần thay đổi
export default function FuzzyTuningColumn({ data, isLoading, isSaving, onSave, suggestion, isSuggestionLoading = false, suggestionAction, showSuggestion = true, readOnly = false }: Props) {
  const [form, setForm] = useState<ExpertFuzzyTuning>(DEFAULT_FUZZY_TUNING)
  const [suggestionDismissed, setSuggestionDismissed] = useState(false)

  useEffect(() => { if (data) setForm(data) }, [data])

  const base = data ?? DEFAULT_FUZZY_TUNING
  // Số của Zone đang chọn chưa tải xong thì không có gì để lưu: lúc đó base là bộ mặc định, form có thể còn số của Zone trước
  const dirtyCount = !data ? 0 : ROWS.filter(row => form[row.key] !== base[row.key]).length
    + (form.fuzzy_input_filter !== base.fuzzy_input_filter ? 1 : 0)

  function handleSave() {
    if (!data) return
    const changed: Partial<ExpertFuzzyTuning> = {}
    for (const row of ROWS) {
      if (form[row.key] !== base[row.key]) changed[row.key] = form[row.key]
    }
    if (form.fuzzy_input_filter !== base.fuzzy_input_filter) changed.fuzzy_input_filter = form.fuzzy_input_filter
    if (Object.keys(changed).length > 0) onSave(changed)
  }

  if (isLoading) return <LoadingSkeleton count={5} className="h-12 w-full" />

  return (
    <SectionCard
      title={t('Hệ số mờ')}
      description={t('Lưu xong, cấu hình gửi xuống bộ điều khiển của Zone')}
      help={<TuningRangeList hints={ROWS.map(row => ({
        label: t(row.label),
        range: `Phạm vi: ${FUZZY_TUNING_LIMITS[row.key].min}–${FUZZY_TUNING_LIMITS[row.key].max} ${t(FUZZY_TUNING_LIMITS[row.key].unit)}`,
        defaultValue: `Mặc định: ${DEFAULT_FUZZY_TUNING[row.key]}`,
      }))} />}
    >
      {showSuggestion && (
        <FuzzySuggestionBox
          suggestion={suggestion}
          isLoading={isSuggestionLoading}
          action={suggestionAction}
          onDismiss={() => setSuggestionDismissed(true)}
          dismissed={suggestionDismissed}
        />
      )}

      <div className="divide-y divide-warmGray/10">
      <fieldset disabled={isSaving} className="divide-y divide-warmGray/10">
        {ROWS.map(row => (
          <TuningStepperInput
            key={row.key}
            label={t(row.label)}
            subLabel={t('Mặc định: {{value}}', { value: DEFAULT_FUZZY_TUNING[row.key] })}
            value={readOnly ? base[row.key] : form[row.key]}
            onChange={value => setForm(previous => ({ ...previous, [row.key]: value }))}
            min={FUZZY_TUNING_LIMITS[row.key].min}
            max={FUZZY_TUNING_LIMITS[row.key].max}
            step={row.step}
            decimals={row.decimals}
            unit={t(FUZZY_TUNING_LIMITS[row.key].unit)}
            readOnly={readOnly}
          />
        ))}
      </fieldset>

        {/* Cờ lọc nhiễu đầu vào: cùng dạng hàng với các hệ số, giải thích đầy đủ trong nút (i) */}
        <div className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-sm font-medium text-charcoal">
              {t('Lọc nhiễu số đo')}
              <InfoTip>{t('Làm mượt nhiệt độ và độ ẩm trước khi đưa vào bộ điều khiển để rơ-le ít bật tắt vì nhiễu. Tắt tạm để so sánh số lần bật tắt mỗi giờ.')}</InfoTip>
            </p>
            <p className="mt-0.5 text-small italic text-warmGray">{t('Làm mượt số đo để rơ-le ít bật tắt vì nhiễu')}</p>
          </div>
          {readOnly ? (
            <p className="shrink-0 text-sm font-semibold text-charcoal">{base.fuzzy_input_filter ? t('Bật') : t('Tắt')}</p>
          ) : (
            <Toggle
              checked={form.fuzzy_input_filter}
              onChange={checked => setForm(previous => ({ ...previous, fuzzy_input_filter: checked }))}
              aria-label={t('Lọc nhiễu số đo')}
              disabled={isSaving}
            />
          )}
        </div>
      </div>
      {!readOnly && <TuningSaveBar changedCount={dirtyCount} isSaving={isSaving} onSave={handleSave} onCancel={() => setForm(base)} />}
    </SectionCard>
  )
}
