// Bước 2: xác thực mã thiết bị và mã kích hoạt; lỗi nói đúng lý do theo mã lỗi của backend
import { useState } from 'react'
import { deviceApi } from '@/apis/shared/devices.api'
import { Button } from '@/components/ui'
import { canValidateDevice, cameraRegisterInput, sensorRegisterInput } from '@/components/features/farm-owner/onboarding/onboarding.utils'
import { describeRegistrationFailure, type RegistrationFailure } from '@/components/features/farm-owner/onboarding/registrationFailure'
import { parseDeviceLabelCode } from '@/lib/qrCode'
import { Thermometer, Camera, QrCode, CheckCircle2, X, AlertTriangle, XCircle, ArrowLeft, ArrowRight } from 'lucide-react'
import { ACTIVATION_KEY_MAX_LENGTH, DEVICE_ID_MAX_LENGTH, deviceIdError } from '@/validations/common/deviceId.validation'
import type { OnboardingState } from './onboardingTypes'
import FieldError from '@/components/ui/FieldError'
import { deviceSetupDict, type DeviceSetupKey } from '@/constants/deviceSetup.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { tr } from '@/i18n'

type ValidateStatus = 'idle' | 'loading' | 'success' | 'error'

interface Props {
  data: OnboardingState
  patch: (p: Partial<OnboardingState>) => void
  onNext: () => void
  onBack: () => void
}

// Tên loại thiết bị trong từ điển
const DEVICE_LABEL: Record<OnboardingState['deviceType'], DeviceSetupKey> = { SENSOR_NODE: 'common.controller', CAMERA_NODE: 'common.camera' }

export function Step2Validate({ data, patch, onNext, onBack }: Props) {
  const { t, lang } = useTranslation(deviceSetupDict)
  const deviceLabel = t(DEVICE_LABEL[data.deviceType])
  const [status, setStatus] = useState<ValidateStatus>(data.deviceDbId ? 'success' : 'idle')
  const [failure, setFailure] = useState<RegistrationFailure | null>(null)
  // Model backend trả về khi vừa xác thực; nối lại thiết bị đã đăng ký thì chưa có
  const [validatedModel, setValidatedModel] = useState<string | undefined>(undefined)
  const [showQrInput, setShowQrInput] = useState(false)
  const [qrRaw, setQrRaw] = useState('')
  const [qrError, setQrError] = useState('')

  const canSubmit = canValidateDevice(data)
  // Báo ngay khi mã đã gõ sai mẫu; ô còn trống thì chưa báo
  const idProblem = data.deviceId.trim() ? deviceIdError(data.deviceId) : undefined

  function handleQrPaste() {
    const parsed = parseDeviceLabelCode(qrRaw)
    if (!parsed) {
      setQrError(t('validate.qrInvalid'))
      return
    }
    patch({ deviceId: parsed.deviceId, secretKey: parsed.secretKey })
    setStatus('idle')
    setQrError('')
    setShowQrInput(false)
    setQrRaw('')
  }

  async function handleValidate() {
    if (!canSubmit) return
    setStatus('loading')
    setFailure(null)
    try {
      // Camera gắn nhà (house_id), bộ điều khiển gắn Zone
      const res = data.deviceType === 'CAMERA_NODE'
        ? await deviceApi.registerCameraNode(cameraRegisterInput(data))
        : await deviceApi.registerSensorNode(sensorRegisterInput(data))
      patch({ deviceDbId: res.data.data._id })

      setValidatedModel((res.data.data as { model?: string }).model)
      setStatus('success')
    } catch (err: unknown) {
      setFailure(describeRegistrationFailure(err, lang))
      setStatus('error')
    }
  }

  const DeviceIcon = data.deviceType === 'SENSOR_NODE' ? Thermometer : Camera

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <h2 className="text-lg font-bold text-charcoal">{t('validate.title')}</h2>
          <p className="mt-1 text-sm text-warmGray">{t('validate.hint')}</p>
        </div>
        {/* I-01: Read-only badge hiển thị device type đã chọn ở Step 1 */}
        <span className="inline-flex items-center gap-1 rounded-full bg-charcoal/5 px-2.5 py-1 text-xs font-semibold text-charcoal">
          <DeviceIcon className="h-3.5 w-3.5" />
          {deviceLabel}
        </span>
      </div>

      {/* I-07: Mã thiết bị + QR toggle */}
      <div className="flex flex-col gap-1.5">
        <label className="label-caption" htmlFor="onboarding-device-id">{t('validate.deviceId')}</label>
        <div className="flex gap-2">
          <input
            id="onboarding-device-id"
            value={data.deviceId}
            disabled={status === 'success'}
            onChange={e => { patch({ deviceId: e.target.value }); setStatus('idle') }}
            placeholder={t('validate.deviceIdPlaceholder')}
            // Dư vài ký tự để mã dán quá dài vẫn hiện lỗi thay vì bị cắt lặng lẽ
            maxLength={DEVICE_ID_MAX_LENGTH + 10}
            aria-invalid={idProblem ? true : undefined}
            className={`input flex-1 tabular-nums ${
              failure?.tone === 'warning' ? 'border-2 border-climateOrange focus:border-climateOrange' : ''
            }`}
          />
          <button
            type="button"
            onClick={() => { setShowQrInput(v => !v); setQrError('') }}
            className="flex items-center justify-center rounded-xl border border-graphite/20 px-3 text-warmGray hover:bg-graphite/10"
            title={t(showQrInput ? 'validate.qrClose' : 'validate.qrOpen')}
            aria-label={t(showQrInput ? 'validate.qrClose' : 'validate.qrOpen')}
            aria-expanded={showQrInput}
          >
            {showQrInput ? <X className="h-5 w-5" /> : <QrCode className="h-5 w-5" />}
          </button>
        </div>
        {idProblem && <FieldError>{tr(idProblem)}</FieldError>}
      </div>

      {/* QR URI paste panel */}
      {showQrInput && (
        <div className="flex flex-col gap-2 rounded-xl border border-graphite/15 bg-graphite/[0.04] p-3">
          <label className="label-caption" htmlFor="onboarding-qr-text">{t('validate.qrLabel')}</label>
          <div className="flex gap-2">
            <input
              id="onboarding-qr-text"
              value={qrRaw}
              onChange={e => { setQrRaw(e.target.value); setQrError('') }}
              placeholder="swiftletcare://claim?d=…&k=…"
              className="input flex-1 text-xs tabular-nums"
              autoFocus
            />
            <Button type="button" onClick={handleQrPaste} className="shrink-0">{t('validate.qrFill')}</Button>
          </div>
          {qrError && <FieldError>{qrError}</FieldError>}
        </div>
      )}

      {/* I-06: Mã kích hoạt */}
      <div className="flex flex-col gap-1.5">
        <label className="label-caption" htmlFor="onboarding-secret-key">{t('validate.activationKey')}</label>
        <input
          id="onboarding-secret-key"
          value={data.secretKey}
          disabled={status === 'success'}
          onChange={e => { patch({ secretKey: e.target.value }); setStatus('idle') }}
          placeholder={t('validate.activationKeyPlaceholder')}
          autoComplete="off"
          spellCheck={false}
          maxLength={ACTIVATION_KEY_MAX_LENGTH + 10}
          className="input w-full tabular-nums"
        />
      </div>

      <Button
        onClick={handleValidate}
        loading={status === 'loading'}
        disabled={!canSubmit || status === 'loading' || status === 'success'}
        className="w-full justify-center"
      >
        {t('validate.submit')}
      </Button>

      {status === 'success' && (
        <div className="flex items-start gap-3 rounded-xl border border-limeMist/30 bg-limeMist/10 px-4 py-3">
          <CheckCircle2 className="h-6 w-6 text-success shrink-0" />
          <div>
            <p className="font-semibold text-charcoal">{t('validate.ok')}</p>
            <p className="text-sm text-charcoal/70">
              {validatedModel ? t('validate.model', { model: `${validatedModel} · ${deviceLabel}` }) : t('validate.verified', { device: deviceLabel })}
            </p>
          </div>
        </div>
      )}

      {failure && (
        <div
          role="alert"
          className={`rounded-xl border border-l-4 px-4 py-3 ${
            failure.tone === 'warning'
              ? 'border-climateOrange/30 border-l-climateOrange bg-climateOrange/[0.08]'
              : failure.tone === 'error'
                ? 'border-alertRed/30 border-l-alertRed bg-alertRed/5'
                : 'border-graphite/30 border-l-graphite bg-graphite/5'
          }`}
        >
          <p className={`flex items-center gap-1.5 font-semibold ${failure.tone === 'warning' ? 'text-climateOrange' : failure.tone === 'error' ? 'text-alertRed' : 'text-charcoal'}`}>
            {failure.tone === 'warning' ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
            <span>{failure.title}</span>
          </p>
          <p className="mt-1 text-sm text-warmGray">{failure.detail}</p>
        </div>
      )}

      <div className="flex gap-3 border-t border-graphite/10 pt-4">
        <Button variant="secondary" onClick={onBack} className="flex-1">
          <ArrowLeft className="h-4 w-4" />
          {t('common.back')}
        </Button>
        <Button onClick={onNext} disabled={status !== 'success'} className="flex-1">
          {t('common.next')}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
