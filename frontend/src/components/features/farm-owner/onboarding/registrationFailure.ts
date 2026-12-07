// Lý do đăng ký thiết bị thất bại, nói đúng theo mã lỗi của backend (error.code); mã lạ thì theo mã HTTP
import { deviceSetupDict } from '@/constants/deviceSetup.i18n'
import { translate } from '@/lib/i18n'
import type { Lang } from '@/stores/languageStore'

export type FailureTone = 'warning' | 'error' | 'neutral'

export interface RegistrationFailure {
  tone: FailureTone
  title: string
  // Việc cần làm tiếp
  detail: string
}

interface ErrorShape {
  response?: { status?: number; data?: { error?: { code?: string } } }
}

// Mã lỗi backend có câu riêng, kèm mức của khung báo; chữ nằm ở deviceSetupDict (failure.<mã>.title / .detail)
const TONE_BY_CODE = {
  INVALID_DEVICE_LABEL: 'error',
  DEVICE_REVOKED: 'error',
  DEVICE_ALREADY_REGISTERED: 'warning',
  DEVICE_IN_OTHER_FARM: 'warning',
  DEVICE_RESERVED: 'warning',
  ZONE_HAS_CONTROLLER: 'warning',
  SETUP_LOCATION_NOT_ALLOWED: 'error',
} as const satisfies Record<string, FailureTone>

type FailureKind = keyof typeof TONE_BY_CODE | 'NETWORK' | 'SERVER' | 'UNKNOWN'

function failure(kind: FailureKind, tone: FailureTone, lang: Lang): RegistrationFailure {
  return {
    tone,
    title: translate(deviceSetupDict, lang, `failure.${kind}.title`),
    detail: translate(deviceSetupDict, lang, `failure.${kind}.detail`),
  }
}

export function describeRegistrationFailure(err: unknown, lang: Lang = 'vi'): RegistrationFailure {
  const { response } = (err ?? {}) as ErrorShape
  if (!response) return failure('NETWORK', 'neutral', lang)
  const code = response.data?.error?.code ?? ''
  if (Object.prototype.hasOwnProperty.call(TONE_BY_CODE, code)) {
    const known = code as keyof typeof TONE_BY_CODE
    return failure(known, TONE_BY_CODE[known], lang)
  }
  if (response.status !== undefined && response.status >= 500) return failure('SERVER', 'neutral', lang)
  return failure('UNKNOWN', 'neutral', lang)
}
