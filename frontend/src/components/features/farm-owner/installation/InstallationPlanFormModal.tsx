import { useState, type FormEvent } from 'react'
import { PlusIcon, TrashIcon } from '@phosphor-icons/react'
import { Button, FieldError, Input, Modal, ModalFooter, SelectMenu, Textarea, Toggle } from '@/components/ui'
import {
  DEFAULT_CHECKLIST_KEYS, EXTRA_CHECKLIST_MAX_LENGTH, MAX_EXTRA_CHECKLIST, PLAN_NOTE_MAX_LENGTH, PRESET_CHECKLIST_KEYS, checklistCount, checklistSuggestions, emptyPlanForm, formFromPlan, hasPlanFormErrors,
  toPlanBody, validatePlanForm, type PlanForm, type PlanFormErrorCode, type PlanZone,
} from '@/components/features/farm-owner/installation/installationPlan.utils'
import { installationDict, type InstallationKey } from '@/constants/installation.i18n'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useInstallationPlanActions, useInstallationPlans } from '@/hooks/shared/useInstallationPlans'
import { getApiErrorCode, getApiErrorGroup } from '@/lib/apiError'
import { useToastStore } from '@/stores/toastStore'
import type { InstallationPlan } from '@/types'

const ERROR_KEY: Record<PlanFormErrorCode, InstallationKey> = {
  range: 'form.errorRange',
  length: 'form.errorLength',
  empty: 'form.errorEmpty',
  tooMany: 'form.errorTooMany',
}

// Giá trị của dòng "Khác" trong ô chọn mục checklist; mục thật không bao giờ trùng
const OTHER = '__other__'

interface InstallationPlanFormModalProps {
  houseId: string
  zones: PlanZone[]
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
    const taken = new Set(zones.filter(zone => zone.controllerId).map(zone => zone._id))
    return plan ? formFromPlan(plan, zoneIds, taken) : emptyPlanForm(zoneIds)
  })
  const allTaken = zones.length > 0 && zones.every(zone => zone.controllerId)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Đã lưu mà gửi lỗi: lần bấm sau sửa bản đã lưu, không lập bản thứ hai
  const [savedId, setSavedId] = useState(plan?._id ?? null)
  const isPending = create.isPending || update.isPending || submit.isPending

  // Mọi kế hoạch Chủ nhà yến xem được (mọi nhà, mọi trạng thái): nguồn gợi ý checklist
  const { data: earlierPlans } = useInstallationPlans({})
  const suggestions = checklistSuggestions(earlierPlans ?? [], form.extraChecklist, PRESET_CHECKLIST_KEYS.map(key => t(key)))

  // Chỉ hiện danh sách của loại thiết bị kế hoạch này lắp
  const installedKinds = ([
    ['SENSOR', Object.values(form.controllers).some(Boolean)],
    ['CAMERA', Number(form.cameras) > 0],
  ] as const).filter(([, isInstalled]) => isInstalled).map(([kind]) => kind)
  const toggleDefault = (kind: 'SENSOR' | 'CAMERA', index: number) => setForm(previous => {
    const list = previous.skipped[kind]
    const next = list.includes(index) ? list.filter(value => value !== index) : [...list, index]
    return { ...previous, skipped: { ...previous.skipped, [kind]: next } }
  })

  const errors = validatePlanForm(form)
  const shown = isSubmitted ? errors : { extraChecklist: {} }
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
      if (getApiErrorCode(saveError) === 'ZONE_HAS_CONTROLLER') setError(t('form.zoneTaken'))
      else setError(!savedId && getApiErrorGroup(saveError) === 'conflict' ? t('form.conflict') : apiErrorMessage(saveError))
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
            <p className="text-xs text-warmGray">{t('form.controllersHelp')}</p>
            <ul className="flex flex-col divide-y divide-warmGray/10 rounded-xl border border-warmGray/20 px-3">
              {zones.map(zone => (
                <li key={zone._id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-charcoal">{zone.name}</p>
                    <p className="truncate text-xs text-warmGray">
                      {zone.controllerId
                        ? t('form.zoneHasController', { id: zone.controllerId })
                        : t(form.controllers[zone._id] ? 'form.zoneWillInstall' : 'form.zoneNoController')}
                    </p>
                  </div>
                  {/* Zone đã có Bộ điều khiển: không có công tắc, tránh hiểu là sẽ lắp thêm */}
                  {!zone.controllerId && (
                    <Toggle
                      checked={Boolean(form.controllers[zone._id])}
                      aria-label={t('form.installIn', { zone: zone.name })}
                      onChange={checked => setField({ controllers: { ...form.controllers, [zone._id]: checked } })}
                    />
                  )}
                </li>
              ))}
            </ul>
            {allTaken && <p className="text-xs text-warmGray">{t('form.allZonesTaken')}</p>}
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
          <span className="label-caption">{t('form.checklist')}</span>
          <p className="text-xs text-warmGray">{t(installedKinds.length > 0 ? 'form.checklistHelp' : 'form.checklistNoDevice')}</p>
          {installedKinds.map(kind => {
            const labels = DEFAULT_CHECKLIST_KEYS[kind].map(key => t(key))
            return (
              <fieldset key={kind} className="flex flex-col gap-2 rounded-xl border border-warmGray/20 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="float-left text-sm font-semibold text-charcoal">{t(`line.${kind}`)}</legend>
                  <span className="text-xs text-warmGray" aria-live="polite">{t('form.checklistCount', { n: checklistCount(form, labels, kind) })}</span>
                </div>
                {labels.map((label, index) => (
                  <label key={label} className="flex cursor-pointer items-center gap-2 text-sm text-charcoal">
                    <input type="checkbox" className="h-4 w-4 rounded accent-charcoal" checked={!form.skipped[kind].includes(index)} onChange={() => toggleDefault(kind, index)} />
                    {label}
                  </label>
                ))}
              </fieldset>
            )
          })}
        </div>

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
          {form.extraChecklist.length < MAX_EXTRA_CHECKLIST && (suggestions.length > 0 ? (
            // Chọn mục đã dùng ở kế hoạch trước, hoặc Khác để tự nhập; ô chọn luôn quay về dòng đầu
            <div className="w-full">
              <SelectMenu
                field
                wrapLabels
                highlightFiltered={false}
                value=""
                ariaLabel={t('form.addExtra')}
                options={[
                  { value: '', label: `+ ${t('form.addExtra')}` },
                  ...suggestions.map(item => ({ value: item, label: item })),
                  { value: OTHER, label: t('form.extraOther') },
                ]}
                onChange={value => {
                  if (value) setField({ extraChecklist: [...form.extraChecklist, value === OTHER ? '' : value] })
                }}
              />
            </div>
          ) : (
            <Button type="button" variant="secondary" size="sm" className="self-start" onClick={() => setField({ extraChecklist: [...form.extraChecklist, ''] })}>
              <PlusIcon size={14} weight="bold" />
              {t('form.addExtra')}
            </Button>
          ))}
        </div>

        {shown.total && <FieldError>{t(ERROR_KEY[shown.total])}</FieldError>}
        {error && <FieldError>{error}</FieldError>}

        <ModalFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isPending}>{t('form.close')}</Button>
          <Button type="submit" variant="secondary" disabled={isPending}>{t('form.saveDraft')}</Button>
          <Button type="button" loading={isPending} onClick={() => void save(true)}>{t('form.submit')}</Button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
