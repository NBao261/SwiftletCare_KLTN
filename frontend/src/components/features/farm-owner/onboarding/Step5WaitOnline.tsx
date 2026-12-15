// Bước cuối: chờ thiết bị gửi tín hiệu trong 15 phút rồi báo kết quả; chỉ nói điều hệ thống thật sự biết
import { useState, useEffect, useRef } from 'react'
import { Check, Loader2, AlertTriangle, Circle, RotateCcw, XCircle, CheckCircle2 } from 'lucide-react'
import { useDeviceStatusEvents, useSensorNode } from '@/hooks/shared/useDevices'
import { useHouseCameras } from '@/hooks/farm-owner/useHouseCameras'
import { Button } from '@/components/ui'
import CameraSourceHelp from '@/components/features/farm-owner/devices/CameraSourceHelp'
import { deviceSetupDict, type DeviceSetupKey } from '@/constants/deviceSetup.i18n'
import { useTranslation } from '@/hooks/common/useTranslation'
import { cn } from '@/lib/cn'
import { formatDateTime, formatHourMinute } from '@/lib/i18n'
import { SETUP_TIMEOUT_MS, evaluateSetup, type ProgressStep } from './setupProgress'
import type { OnboardingState } from './onboardingTypes'

// Controller gửi heartbeat 30 s/lần, backend so phiên bản cấu hình ở mỗi heartbeat
const CONFIG_POLL_MS = 10_000
// Tình trạng camera IP không có sự kiện socket: đọc lại khi đang chờ hình (hằng giao diện)
const CAMERA_POLL_MS = 5_000

// Việc nên kiểm tra khi không có tín hiệu, xếp theo thứ tự nên làm; không khẳng định nguyên nhân
const SENSOR_CHECKS: DeviceSetupKey[] = ['wait.check.power', 'wait.check.band', 'wait.check.password', 'wait.check.signal', 'wait.check.admin']
const CAMERA_CHECKS: DeviceSetupKey[] = ['wait.check.cameraPc', 'wait.check.cameraId', 'wait.check.admin']

// Vòng đếm ngược: bán kính 52 trong viewBox 120 → chu vi để tính stroke-dashoffset
const RING_R = 52
const RING_C = 2 * Math.PI * RING_R

// Các mốc nối bằng đường dọc, mỗi mốc kèm thời điểm hoặc lý do cụ thể
function StepList({ steps }: { steps: ProgressStep[] }) {
  return (
    <ol className="flex w-full max-w-sm flex-col text-left">
      {steps.map((step, index) => (
        <li key={step.id} className="relative flex items-start gap-3 pb-4 last:pb-0">
          {index < steps.length - 1 && (
            <span aria-hidden className={cn('absolute left-[11px] top-6 h-[calc(100%-12px)] w-0.5 rounded-full transition-colors duration-500', step.state === 'done' ? 'bg-charcoal' : 'bg-graphite/15')} />
          )}
          <span
            className={cn(
              'relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors duration-300',
              step.state === 'done' && 'bg-charcoal text-white',
              step.state === 'active' && 'bg-limeMist text-charcoal ring-1 ring-charcoal',
              step.state === 'failed' && 'bg-alertRed text-white',
              step.state === 'pending' && 'bg-white text-warmGray ring-2 ring-graphite/15',
            )}
          >
            {step.state === 'done' && <Check size={14} strokeWidth={2.5} />}
            {step.state === 'active' && <Loader2 size={14} strokeWidth={2.5} className="animate-spin motion-reduce:animate-none" />}
            {step.state === 'failed' && <XCircle size={14} strokeWidth={2.5} />}
            {step.state === 'pending' && <Circle size={8} className="fill-current text-graphite/30" />}
          </span>
          <div className="min-w-0">
            <p className={cn('text-sm', step.state === 'done' ? 'font-medium text-charcoal' : step.state === 'active' || step.state === 'failed' ? 'font-semibold text-charcoal' : 'text-warmGray')}>{step.label}</p>
            {step.detail && <p className={cn('text-xs', step.state === 'failed' ? 'text-alertRed' : 'text-warmGray')}>{step.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

interface Props {
  data: OnboardingState
  // Rời màn thiết lập (đã xong hoặc bỏ qua)
  onSuccess: () => void
  onRetry: () => void
  // Nơi nút thoát đưa về: danh sách thiết bị, hoặc trang Zone đã mở thiết lập
  leaveLabel?: string
}

export function Step5WaitOnline({ data, onSuccess, onRetry, leaveLabel: leaveLabelProp }: Props) {
  const { t, lang } = useTranslation(deviceSetupDict)
  const leaveLabel = leaveLabelProp ?? t('page.leaveDevices')
  const [now, setNow] = useState(() => Date.now())
  // Sự kiện socket DEVICE_STATUS_CHANGE: báo ngay, không chờ lần đọc lại
  const [socketOnline, setSocketOnline] = useState(false)
  const isCamera = data.deviceType === 'CAMERA_NODE'
  const startedAt = useRef(Date.now())

  // Thiết bị đã ONLINE từ trước thì socket không còn sự kiện nào: đọc trạng thái từ API
  const { data: sensor } = useSensorNode(isCamera ? undefined : data.deviceDbId, CONFIG_POLL_MS)
  const { data: cameras } = useHouseCameras(isCamera ? data.location.houseId : undefined, CAMERA_POLL_MS)
  const camera = isCamera ? cameras?.find(item => item._id === data.deviceDbId) : undefined
  const device = isCamera ? camera : sensor

  // Camera gắn nhà nên nghe ở room house:<houseId>, bộ điều khiển ở room zone:<zoneId>
  useDeviceStatusEvents(
    isCamera ? { houseId: data.location.houseId } : { zoneId: data.location.zoneId },
    data.deviceDbId,
    status => { if (status === 'ONLINE') setSocketOnline(true) },
  )

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const progress = evaluateSetup({
    isCamera, now, startedAt: startedAt.current, socketOnline,
    registeredAt: device?.registered_at,
    status: device?.status,
    lastHeartbeat: device?.last_heartbeat,
    configSync: sensor?.config_sync,
    cameraStatus: camera?.camera_status,
    formatTime: formatDateTime,
    lang,
  })
  const { verdict, steps } = progress

  const failureIcon = (
    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-alertRed/10 text-alertRed">
      <AlertTriangle size={30} strokeWidth={1.8} />
    </div>
  )

  if (verdict === 'ready') {
    // Chi tiết kết quả: chỉ những giá trị thiết bị đã báo
    const lastSeen = device?.last_heartbeat
    const facts = [
      lastSeen ? t('wait.lastSeen', { time: formatHourMinute(lastSeen) }) : undefined,
      sensor?.firmware_version ? t('wait.firmware', { version: sensor.firmware_version }) : undefined,
      sensor?.rssi !== undefined && sensor.rssi !== null ? t('wait.rssi', { rssi: sensor.rssi }) : undefined,
    ].filter(Boolean)
    return (
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success/10 text-success">
          <CheckCircle2 size={32} strokeWidth={1.8} />
        </div>
        <div>
          <h2 className="text-lg font-bold text-charcoal">{t('wait.readyTitle')}</h2>
          {facts.length > 0 && <p className="mt-1 text-sm text-warmGray">{facts.join(' · ')}</p>}
        </div>
        <StepList steps={steps} />
        <Button onClick={onSuccess} className="w-full max-w-xs justify-center">{leaveLabel}</Button>
      </div>
    )
  }

  if (verdict === 'config-stuck') {
    return (
      <div className="flex flex-col items-center gap-5 text-center">
        {failureIcon}
        <div>
          <h2 className="text-lg font-bold text-charcoal">{t('wait.configStuckTitle')}</h2>
          <p className="mt-1 text-sm text-warmGray">{t('wait.configStuckHint')}</p>
        </div>
        <StepList steps={steps} />
        <Button onClick={onSuccess} className="w-full max-w-xs justify-center">{leaveLabel}</Button>
      </div>
    )
  }

  // Camera đếm chim đã online mà chưa có hình: sửa địa chỉ, hoặc rời trang và làm tiếp sau
  const videoActions = (
    <div className="flex w-full max-w-xs flex-col gap-2">
      <Button variant="secondary" onClick={onRetry} className="w-full justify-center">{t('wait.editSource')}</Button>
      <button type="button" onClick={onSuccess} className="text-sm text-warmGray hover:text-charcoal">{t('wait.skip')}</button>
    </div>
  )

  if (verdict === 'no-video') {
    return (
      <div className="flex flex-col items-center gap-5 text-center">
        {failureIcon}
        <div>
          <h2 className="text-lg font-bold text-charcoal">{t('wait.noVideoTitle')}</h2>
          <p className="mt-1 text-sm text-warmGray">{t('wait.noVideoHint')}</p>
        </div>
        <StepList steps={steps} />
        <CameraSourceHelp status={camera?.camera_status} className="w-full max-w-sm text-left" />
        {videoActions}
      </div>
    )
  }

  if (verdict === 'timed-out') {
    return (
      <div className="flex flex-col items-center gap-5 text-center">
        {failureIcon}
        <div>
          <h2 className="text-lg font-bold text-charcoal">{t('wait.timedOutTitle')}</h2>
          <p className="mt-1 text-sm text-warmGray">{t('wait.timedOutHint')}</p>
        </div>
        <StepList steps={steps} />
        <div className="w-full max-w-sm text-left">
          <p className="text-sm font-semibold text-charcoal">{t('wait.checkTitle')}</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-warmGray">
            {(isCamera ? CAMERA_CHECKS : SENSOR_CHECKS).map(check => <li key={check}>{t(check)}</li>)}
          </ol>
        </div>
        <div className="flex w-full max-w-xs flex-col gap-2">
          <Button onClick={onRetry} className="w-full justify-center">
            <RotateCcw className="h-4 w-4" />
            {t(isCamera ? 'wait.retry' : 'wait.retryWifi')}
          </Button>
          <button type="button" onClick={onSuccess} className="text-sm text-warmGray hover:text-charcoal">
            {t('wait.skip')}
          </button>
        </div>
      </div>
    )
  }

  // Đang chờ: vòng đếm ngược 15', chấm "radar" lan ra khi chưa online
  const online = steps[1].state === 'done'
  const ratio = Math.min(1, progress.elapsedMs / SETUP_TIMEOUT_MS)
  const remainMins = Math.floor(progress.remainingMs / 60_000)
  const remainSecs = Math.floor((progress.remainingMs % 60_000) / 1000)
  const heading = t(online ? (isCamera ? 'wait.checkingCamera' : 'wait.applyingConfig') : 'wait.waitingSignal')
  const hint = t(online ? 'wait.hintOnline' : 'wait.hintOffline')

  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div className="relative flex h-36 w-36 items-center justify-center">
        {!online && <span aria-hidden className="absolute inset-3 animate-ping-soft rounded-full bg-limeMist motion-reduce:animate-none" />}
        <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="60" cy="60" r={RING_R} fill="none" strokeWidth="6" className="stroke-graphite/10" />
          <circle
            cx="60" cy="60" r={RING_R} fill="none" strokeWidth="6" strokeLinecap="round"
            className={cn('transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none', online ? 'stroke-success' : 'stroke-charcoal')}
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * ratio}
          />
        </svg>
        <div className="relative z-10 flex flex-col items-center">
          <span className="text-metric tabular-nums text-charcoal" role="timer" aria-label={t('wait.timeLeft')}>
            {String(remainMins).padStart(2, '0')}:{String(remainSecs).padStart(2, '0')}
          </span>
          <span className="text-xs text-warmGray">{t('wait.remaining')}</span>
        </div>
      </div>

      <div>
        <h2 className="text-lg font-bold text-charcoal">{heading}</h2>
        <p className="mt-1 text-xs text-warmGray">{hint}</p>
        {!isCamera && !online && <p className="mt-1 text-xs text-warmGray">{t('wait.bandNote')}</p>}
      </div>

      <StepList steps={steps} />

      {/* Camera đếm chim đã online mà chưa có hình: nói việc cần kiểm và cho sửa địa chỉ */}
      {isCamera && online && (
        <>
          {camera?.camera_status && camera.camera_status !== 'NO_SOURCE' && <CameraSourceHelp status={camera.camera_status} className="w-full max-w-sm text-left" />}
          {videoActions}
        </>
      )}
    </div>
  )
}
