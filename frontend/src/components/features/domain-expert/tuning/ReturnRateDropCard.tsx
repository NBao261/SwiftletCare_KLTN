import { useEffect, useState } from 'react'
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react'
import { Button, SectionCard } from '@/components/ui'
import TuningStepperInput from '@/components/features/domain-expert/tuning/TuningStepperInput'
import { TuningRangeList } from '@/components/features/domain-expert/tuning/TuningRangeTip'
import TuningSaveBar from '@/components/features/domain-expert/tuning/TuningSaveBar'
import { t } from '@/i18n'
import { DEFAULT_RETURN_RATE_DROP_PCT, RETURN_RATE_DROP_LIMIT } from '@/constants/tuningLimits'


interface Props {
  houseName?: string
  value?: number
  isSaving: boolean
  isResetting: boolean
  // Chỉ xem (Farm Owner, Kỹ thuật viên): hiện số đang áp dụng, không có ô nhập, nút lưu và khôi phục; nút (i) vẫn bấm được
  readOnly?: boolean
  onSave: (returnRateDropPct: number) => void
  // Trả về true khi khôi phục được: ô đang sửa dở cũng về mặc định theo
  onReset: () => Promise<boolean> | undefined
}

// mức giảm tỷ lệ chim về là tham số của cả nhà yến (camera ở cửa nhà), đặt riêng với 5 tham số của Zone
export default function ReturnRateDropCard({ houseName, value, isSaving, isResetting, onSave, onReset, readOnly = false }: Props) {
  const base = value ?? DEFAULT_RETURN_RATE_DROP_PCT
  const [draft, setDraft] = useState(base)
  // Khôi phục mặc định xong thì ô đang sửa dở về đúng số đang áp dụng, kể cả khi số đang áp dụng không đổi (đã là mặc định)
  const [resetCount, setResetCount] = useState(0)
  useEffect(() => { setDraft(base) }, [base, resetCount])
  const handleReset = () => {
    void onReset()?.then(succeeded => { if (succeeded) setResetCount(count => count + 1) })
  }

  const dirtyCount = houseName && draft !== base ? 1 : 0


  return (
    <SectionCard
      title={t('Mức giảm tỷ lệ chim về của nhà')}
      description={houseName ? t('Áp cho cả nhà "{{house}}": cảnh báo khi tỷ lệ chim về giảm', { house: houseName }) : t('Chọn một Zone để biết nhà cần chỉnh')}
      help={houseName
        ? <TuningRangeList hints={[{ label: t('Mức giảm tỷ lệ chim về'), range: 'Phạm vi: 5–50%', defaultValue: `Mặc định: ${DEFAULT_RETURN_RATE_DROP_PCT}%` }]} />
        : undefined}
      action={houseName && !readOnly && (
        <Button variant="icon" size="sm" onClick={handleReset} disabled={isResetting} aria-label={t('Khôi phục mặc định')} title={t('Khôi phục mặc định')}>
            <ArrowCounterClockwiseIcon size={16} weight="bold" />
          </Button>
      )}
    >
      {houseName && (
        <fieldset disabled={isSaving} className="contents">
          <TuningStepperInput label={t('Mức giảm tỷ lệ chim về')} value={readOnly ? base : draft}
            onChange={setDraft} min={RETURN_RATE_DROP_LIMIT.min} max={RETURN_RATE_DROP_LIMIT.max} step={5} unit="%" readOnly={readOnly} />
        </fieldset>
      )}
      {houseName && !readOnly && <TuningSaveBar changedCount={dirtyCount} isSaving={isSaving} onSave={() => onSave(draft)} onCancel={() => setDraft(base)} />}
    </SectionCard>
  )
}
