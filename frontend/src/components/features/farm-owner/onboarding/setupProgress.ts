import type { CameraStatus, DeviceStatus } from '@/types'
import { deviceSetupDict, type DeviceSetupKey } from '@/constants/deviceSetup.i18n'
import { translate } from '@/lib/i18n'
import type { Lang } from '@/stores/languageStore'

// Bước chờ cuối của thiết lập: chỉ nói những gì hệ thống thật sự biết (đã đăng ký, đã nhận tín hiệu, đã áp cấu hình, camera báo gì)
export const SETUP_TIMEOUT_MS = 15 * 60 * 1000

export type StepState = 'done' | 'active' | 'pending' | 'failed'

export interface ProgressStep {
  id: 'registered' | 'signal' | 'config' | 'video'
  label: string
  state: StepState
  // Thời điểm hoặc lý do cụ thể
  detail?: string
}

export type SetupVerdict = 'waiting' | 'ready' | 'config-stuck' | 'no-video' | 'timed-out'

export interface SetupInput {
  isCamera: boolean
  now: number
  // Mốc đăng ký; chưa có thì tính từ lúc mở màn
  registeredAt?: string
  startedAt: number
  status?: DeviceStatus
  // Sự kiện socket báo ONLINE trước lần đọc lại
  socketOnline: boolean
  lastHeartbeat?: string
  configSync?: 'PENDING' | 'APPLIED' | 'MISMATCH' | 'UNKNOWN'
  cameraStatus?: CameraStatus | null
  formatTime: (iso: string) => string
  // Ngôn ngữ của chữ trên các mốc; mặc định tiếng Việt
  lang?: Lang
}

export interface SetupProgress {
  verdict: SetupVerdict
  steps: ProgressStep[]
  elapsedMs: number
  remainingMs: number
}

// Lý do camera IP chưa có hình do nút AI báo (progress.video.<status>); chưa nhập địa chỉ là việc còn phải làm, không phải lỗi
export function evaluateSetup(input: SetupInput): SetupProgress {
  const { isCamera, now, registeredAt, startedAt, formatTime, lang = 'vi' } = input
  const text = (key: DeviceSetupKey, params?: Record<string, string>) => translate(deviceSetupDict, lang, key, params)
  const online = input.socketOnline || input.status === 'ONLINE'
  // Camera đã online: đếm lại từ lúc mở màn chờ, vì mỗi lần sửa địa chỉ nút AI cần thời gian nối lại
  const start = registeredAt && !(isCamera && online) ? new Date(registeredAt).getTime() : startedAt
  const elapsedMs = Math.max(0, now - start)
  const remainingMs = Math.max(0, SETUP_TIMEOUT_MS - elapsedMs)
  const timedOut = elapsedMs > SETUP_TIMEOUT_MS

  // UNKNOWN: firmware trước 2.1.0 không báo phiên bản cấu hình, coi như xong
  const configApplied = input.configSync === 'APPLIED' || input.configSync === 'UNKNOWN'
  const configMismatch = input.configSync === 'MISMATCH'

  let verdict: SetupVerdict = 'waiting'
  // Camera xong khi nút AI báo đã có hình (cùng điều kiện đưa vào vận hành, BR-47)
  if (online && (isCamera ? input.cameraStatus === 'OK' : configApplied)) verdict = 'ready'
  else if (!isCamera && online && (configMismatch || timedOut)) verdict = 'config-stuck'
  else if (isCamera && online && timedOut) verdict = 'no-video'
  else if (!online && timedOut) verdict = 'timed-out'

  const registered: ProgressStep = {
    id: 'registered', label: text('progress.registered'), state: 'done',
    detail: registeredAt ? text('progress.at', { time: formatTime(registeredAt) }) : undefined,
  }

  let signalState: StepState = 'active'
  let signalDetail = text('progress.noSignal')
  if (online) {
    signalState = 'done'
    const lastSeen = input.lastHeartbeat
    signalDetail = lastSeen ? text('progress.lastSeen', { time: formatTime(lastSeen) }) : text('progress.hasSignal')
  } else if (timedOut) {
    signalState = 'failed'
    signalDetail = text('progress.signalTimedOut')
  }
  const signal: ProgressStep = { id: 'signal', label: text(isCamera ? 'progress.cameraOnline' : 'progress.deviceOnline'), state: signalState, detail: signalDetail }

  if (isCamera) {
    const status = input.cameraStatus ?? undefined
    let videoState: StepState = 'pending'
    let videoDetail: string | undefined
    if (online && status === 'OK') videoState = 'done'
    else if (online && status && status !== 'NO_SOURCE') videoState = 'failed'
    if (online) videoDetail = text(status ? `progress.video.${status}` : 'progress.videoUnknown')
    return { verdict, steps: [registered, signal, { id: 'video', label: text('progress.video'), state: videoState, detail: videoDetail }], elapsedMs, remainingMs }
  }

  let configState: StepState = 'pending'
  let configDetail: string | undefined
  if (online) {
    if (configApplied) {
      configState = 'done'
      configDetail = input.configSync === 'UNKNOWN' ? text('progress.configUnknown') : undefined
    } else if (configMismatch || timedOut) {
      configState = 'failed'
      configDetail = text('progress.configMismatch')
    } else {
      configState = 'active'
      configDetail = text('progress.configWaiting')
    }
  }
  return { verdict, steps: [registered, signal, { id: 'config', label: text('progress.config'), state: configState, detail: configDetail }], elapsedMs, remainingMs }
}
