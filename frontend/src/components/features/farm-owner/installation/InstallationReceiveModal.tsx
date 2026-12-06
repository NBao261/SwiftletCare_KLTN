import { useEffect, useState, type FormEvent } from 'react'
import { Button, FieldError, Input, Modal } from '@/components/ui'
import { installationDict } from '@/constants/installation.i18n'
import { useApiErrorMessage } from '@/hooks/common/useApiErrorMessage'
import { useTranslation } from '@/hooks/common/useTranslation'
import { useInstallationPlanActions } from '@/hooks/shared/useInstallationPlans'
import { getApiErrorCode } from '@/lib/apiError'
import { useToastStore } from '@/stores/toastStore'

interface InstallationReceiveModalProps {
  planId: string | null
  onClose: () => void
}

// Nhận máy theo mã trên nhãn (FARM-FR-018): nhận xong backend mở phiếu lắp đặt
export default function InstallationReceiveModal({ planId, onClose }: InstallationReceiveModalProps): JSX.Element {
  const { t } = useTranslation(installationDict)
  const apiErrorMessage = useApiErrorMessage()
  const push = useToastStore(state => state.push)
  const { receive } = useInstallationPlanActions()
  const [deviceId, setDeviceId] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (planId) { setDeviceId(''); setError(null) }
  }, [planId])

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    const code = deviceId.trim()
    if (!planId) return
    if (!code) { setError(t('receive.required')); return }
    try {
      await receive.mutateAsync({ id: planId, deviceId: code })
      push(t('receive.done', { device: code }))
      onClose()
    } catch (receiveError) {
      setError(getApiErrorCode(receiveError) === 'DEVICE_NOT_IN_PLAN' ? t('receive.notInPlan') : apiErrorMessage(receiveError))
    }
  }

  return (
    <Modal open={planId !== null} onClose={onClose} title={t('receive.title')} className="max-w-md">
      <form onSubmit={event => void handleSubmit(event)} noValidate className="flex flex-col gap-4">
        <Input
          id="installation-receive-device"
          label={t('receive.label')}
          placeholder={t('receive.placeholder')}
          autoComplete="off"
          value={deviceId}
          onChange={event => setDeviceId(event.target.value)}
        />
        <p className="text-xs text-warmGray">{t('receive.hint')}</p>
        {error && <FieldError>{error}</FieldError>}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={onClose} disabled={receive.isPending}>{t('form.close')}</Button>
          <Button type="submit" loading={receive.isPending}>{t('action.receive')}</Button>
        </div>
      </form>
    </Modal>
  )
}
