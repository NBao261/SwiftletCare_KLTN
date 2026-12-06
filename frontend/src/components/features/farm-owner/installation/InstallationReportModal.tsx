import { useEffect, useState, type FormEvent } from 'react'
import { Button, FieldError, Modal, Textarea } from '@/components/ui'
import ChoiceChips from '@/components/ui/ChoiceChips'
import { installationDict } from '@/constants/installation.i18n'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useInstallationPlanActions } from '@/hooks/shared/useInstallationPlans'
import { useToastStore } from '@/stores/toastStore'
import type { InstallationPlanLine, InstallationProblem } from '@/types'

// Giới hạn ảnh và ghi chú theo api-spec
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const NOTE_MAX_LENGTH = 1000
const PROBLEMS: InstallationProblem[] = ['MISSING', 'DEFECTIVE']

interface InstallationReportModalProps {
  planId: string
  line: InstallationPlanLine | null
  onClose: () => void
}

// Báo máy thiếu hay hỏng khi nhận (FARM-FR-019): dòng chuyển sang chờ máy thay, Quản trị viên cấp máy khác
export default function InstallationReportModal({ planId, line, onClose }: InstallationReportModalProps): JSX.Element {
  const { t } = useTranslation(installationDict)
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(state => state.push)
  const { report } = useInstallationPlanActions()
  const [problem, setProblem] = useState<InstallationProblem>('MISSING')
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!line) return
    setProblem('MISSING'); setNote(''); setPhoto(null); setIsSubmitted(false); setError(null)
  }, [line])

  // Ảnh chỉ thuộc máy hỏng: báo thiếu không kiểm và không gửi ảnh
  function photoErrorOf(): string | null {
    if (problem !== 'DEFECTIVE') return null
    if (!photo) return t('report.photoRequired')
    if (photo.size > MAX_PHOTO_BYTES || !PHOTO_TYPES.includes(photo.type)) return t('report.photoInvalid')
    return null
  }
  const photoError = photoErrorOf()

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    setIsSubmitted(true)
    if (!line || photoError) return
    setError(null)
    try {
      const trimmed = note.trim()
      await report.mutateAsync({
        id: planId, index: line.index, problem, ...(trimmed && { note: trimmed }), ...(problem === 'DEFECTIVE' && photo && { photo }),
      })
      push(t('report.done'))
      onClose()
    } catch (reportError) {
      setError(apiErrorMessage(reportError))
    }
  }

  return (
    <Modal open={line !== null} onClose={onClose} title={t('report.title')} className="max-w-lg">
      <form onSubmit={event => void handleSubmit(event)} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="label-caption">{t('report.problem')}</span>
          <ChoiceChips
            ariaLabel={t('report.problem')}
            value={problem}
            onChange={setProblem}
            options={PROBLEMS.map(value => ({ value, label: t(`problem.${value}`) }))}
          />
        </div>
        {problem === 'DEFECTIVE' && (
          <div className="flex flex-col gap-2">
            <label htmlFor="installation-report-photo" className="label-caption">{t('report.photo')}</label>
            <input
              id="installation-report-photo"
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="text-sm"
              onChange={event => setPhoto(event.target.files?.[0] ?? null)}
            />
            {isSubmitted && photoError && <FieldError>{photoError}</FieldError>}
          </div>
        )}
        <Textarea
          id="installation-report-note"
          label={t('report.note')}
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          onChange={event => setNote(event.target.value)}
        />
        {error && <FieldError>{error}</FieldError>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={report.isPending}>{t('form.close')}</Button>
          <Button type="submit" loading={report.isPending}>{t('report.send')}</Button>
        </div>
      </form>
    </Modal>
  )
}
