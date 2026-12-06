import { useState, type FormEvent } from 'react'
import { PlusIcon, TrashIcon } from '@phosphor-icons/react'
import { Button, FieldError, Input, Modal, Textarea } from '@/components/ui'
import {
  EXTRA_CHECKLIST_MAX_LENGTH, MAX_EXTRA_CHECKLIST, PLAN_NOTE_MAX_LENGTH, emptyPlanForm, formFromPlan, hasPlanFormErrors, toPlanBody,
  validatePlanForm, type PlanForm, type PlanFormErrorCode,
} from '@/components/features/farm-owner/installation/installationPlan.utils'
import { installationDict, type InstallationKey } from '@/constants/installation.i18n'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useInstallationPlanActions } from '@/hooks/shared/useInstallationPlans'
import { getApiErrorGroup } from '@/lib/apiError'
import { useToastStore } from '@/stores/toastStore'
import type { InstallationPlan } from '@/types'

const ERROR_KEY: Record<PlanFormErrorCode, InstallationKey> = {
  range: 'form.errorRange',
  length: 'form.errorLength',
  empty: 'form.errorEmpty',
  tooMany: 'form.errorTooMany',
}

interface InstallationPlanFormModalProps {
  houseId: string
  zones: Array<{ _id: string; name: string }>
  // Bản nháp đang sửa; trống là lập mới
  plan: InstallationPlan | null
  onClose: () => void
}

// Lập hoặc sửa kế hoạch (chỉ dựng khi mở, nên cây nhà tải lại không xoá chữ đang gõ)
export default function InstallationPlanFormModal({ houseId, zones, plan, onClose }: InstallationPlanFormModalProps): JSX.Element {
  const { t } = useTranslation(installationDict)
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(state => state.push)
  const { create, update, submit } = useInstallationPlanActions()
  const [form, setForm] = useState<PlanForm>(() => {
    const zoneIds = zones.map(zone => zone._id)
    return plan ? formFromPlan(plan, zoneIds) : emptyPlanForm(zoneIds)
  })
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Đã lưu mà gửi lỗi: lần bấm sau sửa bản đã lưu, không lập bản thứ hai
  const [savedId, setSavedId] = useState(plan?._id ?? null)
  const isPending = create.isPending || update.isPending || submit.isPending

  const errors = validatePlanForm(form)
  const shown = isSubmitted ? errors : { controllers: {}, extraChecklist: {} }
  const setField = (patch: Partial<PlanForm>) => setForm(previous => ({ ...previous, ...patch }))

  async function save(thenSubmit: boolean): Promise<void> {
    setIsSubmitted(true)
    if (hasPlanFormErrors(errors)) return
    setError(null)
    try {
      const body = toPlanBody(form)
      const saved = savedId ? await update.mutateAsync({ id: savedId, input: body }) : await create.mutateAsync({ ...body, house_id: houseId })
      setSavedId(saved._id)
      if (thenSubmit) await submit.mutateAsync(saved._id)
      push(t(thenSubmit ? 'form.submitted' : 'form.saved'))
      onClose()
    } catch (saveError) {
      setError(!savedId && getApiErrorGroup(saveError) === 'conflict' ? t('form.conflict') : apiErrorMessage(saveError))
    }
  }

  // Nhấn Enter trong một ô chỉ lưu nháp: gửi Quản trị viên phải bấm nút, vì gửi rồi thì không sửa được
  function handleSubmit(event: FormEvent): void {
    event.preventDefault()
    void save(false)
  }

  return (
    <Modal open onClose={onClose} title={t(plan ? 'form.editTitle' : 'form.createTitle')} size="lg" closeOnBackdrop={!isPending}>
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        {zones.length === 0 ? (
          <p className="text-sm text-warmGray">{t('form.noZones')}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <span className="label-caption">{t('form.controllers')}</span>
            <ul className="flex flex-col divide-y divide-warmGray/10 rounded-xl border border-warmGray/20 px-3">
              {zones.map(zone => (
                <li key={zone._id} className="flex items-center justify-between gap-3 py-2">
                  <label htmlFor={`plan-zone-${zone._id}`} className="min-w-0 truncate text-sm text-charcoal">{zone.name}</label>
                  <div className="w-24">
                    <Input
                      id={`plan-zone-${zone._id}`}
                      inputMode="numeric"
                      className="text-right"
                      value={form.controllers[zone._id] ?? ''}
                      error={shown.controllers[zone._id] ? t(ERROR_KEY[shown.controllers[zone._id]]) : undefined}
                      onChange={event => setField({ controllers: { ...form.controllers, [zone._id]: event.target.value } })}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="w-full sm:w-64">
          <Input
            id="plan-cameras"
            label={t('form.cameras')}
            inputMode="numeric"
            value={form.cameras}
            error={shown.cameras ? t(ERROR_KEY[shown.cameras]) : undefined}
            onChange={event => setField({ cameras: event.target.value })}
          />
        </div>

        <Textarea
          id="plan-note"
          label={t('form.note')}
          rows={3}
          maxLength={PLAN_NOTE_MAX_LENGTH}
          value={form.note}
          onChange={event => setField({ note: event.target.value })}
        />

        <div className="flex flex-col gap-2">
          <span className="label-caption">{t('form.extra')}</span>
          {form.extraChecklist.map((item, index) => (
            <div key={index} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  aria-label={t('form.extra')}
                  placeholder={t('form.extraPlaceholder')}
                  maxLength={EXTRA_CHECKLIST_MAX_LENGTH}
                  value={item}
                  error={shown.extraChecklist[index] ? t(ERROR_KEY[shown.extraChecklist[index]]) : undefined}
                  onChange={event => setField({ extraChecklist: form.extraChecklist.map((value, position) => (position === index ? event.target.value : value)) })}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={t('form.removeExtra')}
                onClick={() => setField({ extraChecklist: form.extraChecklist.filter((_, position) => position !== index) })}
              >
                <TrashIcon size={14} />
              </Button>
            </div>
          ))}
          {form.extraChecklist.length < MAX_EXTRA_CHECKLIST && (
            <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => setField({ extraChecklist: [...form.extraChecklist, ''] })}>
              <PlusIcon size={14} weight="bold" />
              {t('form.addExtra')}
            </Button>
          )}
          <p className="text-xs text-warmGray">{t('form.defaultChecklist')}</p>
        </div>

        {shown.total && <FieldError>{t(ERROR_KEY[shown.total])}</FieldError>}
        {error && <FieldError>{error}</FieldError>}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isPending}>{t('form.close')}</Button>
          <Button type="submit" variant="secondary" disabled={isPending}>{t('form.saveDraft')}</Button>
          <Button type="button" loading={isPending} onClick={() => void save(true)}>{t('form.submit')}</Button>
        </div>
      </form>
    </Modal>
  )
}
