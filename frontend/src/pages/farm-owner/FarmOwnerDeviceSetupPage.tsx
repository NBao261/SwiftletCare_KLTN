// Thiết lập 4 bước; bước 3 của Bộ điều khiển là Wi-Fi, của camera là địa chỉ camera IP
import { useState, useCallback, useEffect, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, Card } from '@/components/ui'
import Stepper from '@/components/ui/Stepper'
import { Step1Location }   from '@/components/features/farm-owner/onboarding/Step1Location'
import { Step2Validate }   from '@/components/features/farm-owner/onboarding/Step2Validate'
import { Step3ConnectAP }  from '@/components/features/farm-owner/onboarding/Step3ConnectAP'
import { Step3CameraSource } from '@/components/features/farm-owner/onboarding/Step3CameraSource'
import { Step5WaitOnline } from '@/components/features/farm-owner/onboarding/Step5WaitOnline'
import type { OnboardingState } from '@/components/features/farm-owner/onboarding/onboardingTypes'
import { RESUME_STEP, clearSetupProgress, isDeviceSetupState, loadSetupProgress, saveSetupProgress } from '@/components/features/farm-owner/onboarding/deviceSetupState'
import { DEVICE_LIST_PATH } from '@/components/features/farm-owner/devices/devices.constants'
import { usePageBack } from '@/hooks/common/useBreadcrumb'
import { useAllZones } from '@/hooks/shared/useFarms'
import { useAuthStore } from '@/stores/authStore'
import { deviceSetupDict, type DeviceSetupKey } from '@/constants/deviceSetup.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'

const SENSOR_STEPS: DeviceSetupKey[] = ['stepper.location', 'stepper.validate', 'stepper.wifi', 'stepper.wait']
const CAMERA_STEPS: DeviceSetupKey[] = ['stepper.location', 'stepper.validate', 'stepper.source', 'stepper.wait']

const INITIAL_STATE: OnboardingState = {
  location:   {},
  deviceType: 'SENSOR_NODE',
  deviceId:   '',
  secretKey:  '',
  deviceDbId: '',
}

export default function FarmOwnerDeviceSetupPage() {
  const navigate = useNavigate()
  const { t } = useTranslation(deviceSetupDict)
  const { state } = useLocation()
  const userId = useAuthStore(authState => authState.user?._id)
  // Mở từ trang Zone: vị trí đã chọn sẵn nên vào thẳng bước xác thực, và làm xong thì quay lại trang đó
  const preset = isDeviceSetupState(state) ? state : undefined
  // Đã có thiết bị đăng ký (Thiết lập lại): vào thẳng bước nối lại; còn lại vào bước xác thực khi vị trí đã chọn sẵn
  const [step, setStep] = useState(preset?.deviceDbId ? RESUME_STEP : preset ? 1 : 0)
  const [data, setData] = useState<OnboardingState>(preset ? { ...INITIAL_STATE, location: preset.location, deviceType: preset.deviceType ?? INITIAL_STATE.deviceType, deviceId: preset.deviceId ?? '', deviceDbId: preset.deviceDbId ?? '' } : INITIAL_STATE)
  const [returnTo, setReturnTo] = useState(preset?.returnTo)
  // Thiết bị của chính người này đã đăng ký mà chưa xong (tải lại trang, hay rời đi giữa chừng): hỏi nối lại hay làm mới, không tự nối
  const [unfinished, setUnfinished] = useState(() => loadSetupProgress(userId))
  // Mở từ phiếu lắp đặt thì quay về Phiếu công việc, từ trang Zone thì về Zone
  const returnName = t(returnTo?.startsWith('/work-orders') ? 'page.backWorkOrders' : 'page.backZone')
  const leaveLabel = returnTo ? t('page.leaveTo', { place: returnName }) : t('page.leaveDevices')
  // Nút quay lại ở đầu trang ở mọi bước; đang thiết lập dở thì tiến trình vẫn giữ để nối lại lần sau
  usePageBack(returnTo ?? DEVICE_LIST_PATH, returnTo ? returnName : t('page.backDevices'))

  const patch = (partial: Partial<OnboardingState>) =>
    setData(prev => ({ ...prev, ...partial }))

  const next = useCallback(() => setStep(s => s + 1), [])
  const back = () => setStep(s => s - 1)

  const isCamera    = data.deviceType === 'CAMERA_NODE'
  const stepLabels  = (isCamera ? CAMERA_STEPS : SENSOR_STEPS).map(key => t(key))

  // Giữ tiến trình từ lúc thiết bị đã đăng ký (bước 3 và 4 chờ lâu, dễ bấm tải lại)
  useEffect(() => {
    if (data.deviceDbId && userId) saveSetupProgress({ userId, step, deviceType: data.deviceType, location: data.location, deviceId: data.deviceId, deviceDbId: data.deviceDbId, returnTo })
  }, [userId, step, data.deviceType, data.location, data.deviceId, data.deviceDbId, returnTo])

  function leave() {
    clearSetupProgress()
    navigate(returnTo ?? DEVICE_LIST_PATH)
  }

  // Nối lại thiết bị đang thiết lập dở ở đúng bước đã dừng
  function resume() {
    if (!unfinished) return
    const { step: savedStep, returnTo: savedReturnTo, userId: _savedUser, ...savedData } = unfinished
    setStep(savedStep)
    setData({ ...INITIAL_STATE, ...savedData })
    setReturnTo(savedReturnTo)
    setUnfinished(undefined)
  }

  function discardUnfinished() {
    clearSetupProgress()
    setUnfinished(undefined)
  }

  // Bắt đầu thiết lập khác khi đang làm dở
  function startOver() {
    clearSetupProgress()
    setStep(0)
    setData(INITIAL_STATE)
  }

  // Dòng vị trí đã chọn, hiện từ bước xác thực trở đi
  const { data: allZones } = useAllZones()
  const locationLabel = useMemo(() => {
    const { zoneId, houseId } = data.location
    const zone = allZones?.find(item => item._id === zoneId) ?? allZones?.find(item => item.house_id === houseId)
    if (!zone) return undefined
    return [zone.farmName, zone.houseName, !isCamera && zoneId ? zone.name : undefined].filter(Boolean).join(' · ')
  }, [allZones, data.location, isCamera])

  // Ánh xạ step index sang component theo loại thiết bị
  const lastStep   = stepLabels.length - 1
  const isWaitStep = step === lastStep

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-charcoal">{t('page.title')}</h2>
        <p className="mt-0.5 text-sm text-warmGray">{t('page.subtitle')}</p>
        {step > 0 && locationLabel && (
          <p className="mt-2 text-sm font-semibold text-charcoal">
            {t('page.location', { location: locationLabel })}
            {data.deviceDbId && (
              <button type="button" onClick={startOver} className="ml-3 font-normal text-warmGray underline hover:text-charcoal">
                {t('page.startOver')}
              </button>
            )}
          </p>
        )}
      </div>

      {unfinished && !data.deviceDbId && (
        <Card className="!p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-charcoal">
              {t('page.unfinished', { device: unfinished.deviceId })}
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={resume}>{t('page.resume')}</Button>
              <Button size="sm" variant="secondary" onClick={discardUnfinished}>{t('page.discard')}</Button>
            </div>
          </div>
        </Card>
      )}

      {/* Stepper */}
      <Card className="!p-5">
        <Stepper steps={stepLabels} current={step} />
      </Card>

      {/* Step content */}
      <Card className="!p-6">
        <div key={step} className="animate-step-in motion-reduce:animate-none">
          {step === 0 && <Step1Location data={data} patch={patch} onNext={next} />}
          {step === 1 && <Step2Validate data={data} patch={patch} onNext={next} onBack={back} />}
          {step === 2 && (isCamera
            ? <Step3CameraSource data={data} onNext={next} onBack={back} />
            : <Step3ConnectAP data={data} onNext={next} onBack={back} />)}
          {isWaitStep && (
            <Step5WaitOnline
              data={data}
              leaveLabel={leaveLabel}
              onSuccess={leave}
              onRetry={() => setStep(2)}
            />
          )}
        </div>
      </Card>
    </div>
  )
}
