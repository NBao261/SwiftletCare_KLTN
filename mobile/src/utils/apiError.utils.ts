import type { ApiError } from '@/types'
import { t } from '@/utils/i18n.utils'

// Thông tin rút từ lỗi axios: không có status nghĩa là chưa tới được backend (mất mạng, hết thời gian chờ)
export interface ApiErrorInfo {
  status: number | null
  code: string | null
  details: Record<string, unknown>
}

// Thao tác xác thực đang chạy — cùng một mã lỗi nhưng câu báo khác nhau theo màn
// change-temporary-password: đổi mật khẩu tạm ở lần đăng nhập đầu; change-password: đổi mật khẩu ở tab Tài khoản
export type AuthAction = 'login' | 'request-code' | 'reset-password' | 'change-password' | 'change-temporary-password'

// Chưa tới được backend (mất mạng, sai địa chỉ máy chủ, hết thời gian chờ)
export const NETWORK_ERROR_MESSAGE = 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại'
// Backend nhận request nhưng lỗi phía máy chủ (5xx)
export const SERVER_ERROR_MESSAGE = 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau'
export const INVALID_CODE_MESSAGE = 'Mã xác thực không đúng hoặc đã hết hạn. Vui lòng nhập lại hoặc gửi lại mã'

// Đọc theo cấu trúc thay vì import axios, để hàm thuần và test được không cần mạng
export function readApiError(error: unknown): ApiErrorInfo {
  const response = (error as { response?: { status?: number; data?: Partial<ApiError> } } | null)?.response
  if (!response?.status) return { status: null, code: null, details: {} }
  return {
    status: response.status,
    code: response.data?.error?.code ?? null,
    details: response.data?.error?.details ?? {},
  }
}

// Request không nhận được phản hồi nào từ máy chủ (máy chủ tắt, sai địa chỉ, quá thời gian chờ) — không tính request bị huỷ
// (rời màn, React Query huỷ) và lỗi có status (máy chủ vẫn trả lời, dù là 4xx/5xx). Đọc theo cấu trúc như readApiError
export function isServerUnreachableError(error: unknown): boolean {
  const axiosLike = error as { isAxiosError?: boolean; response?: unknown; code?: string } | null
  if (!axiosLike?.isAxiosError || axiosLike.response) return false
  return axiosLike.code !== 'ERR_CANCELED'
}

// Thời gian chờ đọc được: dưới 1 phút ghi giây, từ 1 phút làm tròn lên theo phút
export function formatWaitTime(seconds: number): string {
  if (seconds < 60) return t('{count} giây', { count: Math.max(1, Math.ceil(seconds)) })
  return t('{count} phút', { count: Math.ceil(seconds / 60) })
}

// Số giây phải chờ khi backend trả 429 RATE_LIMITED; không đọc được thì null
export function getRetryAfterSeconds(errorInfo: ApiErrorInfo): number | null {
  const retryAfterSeconds = errorInfo.details.retryAfterSec
  return typeof retryAfterSeconds === 'number' ? retryAfterSeconds : null
}

// Câu báo lỗi tiếng Việt cho từng thao tác xác thực — không lộ email nào có tài khoản
export function getAuthErrorMessage(error: unknown, action: AuthAction): string {
  const errorInfo = readApiError(error)
  if (errorInfo.status === null) return t(NETWORK_ERROR_MESSAGE)
  if (errorInfo.status >= 500) return t(SERVER_ERROR_MESSAGE)

  if (errorInfo.status === 429) {
    const retryAfterSeconds = getRetryAfterSeconds(errorInfo)
    const waitText = retryAfterSeconds === null ? t('ít phút') : formatWaitTime(retryAfterSeconds)
    // Gửi mã: backend đếm mọi lần yêu cầu; đăng nhập, đặt lại, đổi mật khẩu: chỉ đếm lần nhập sai
    if (action === 'request-code') return t('Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau {wait}', { wait: waitText })
    return t('Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau {wait}', { wait: waitText })
  }

  if (errorInfo.code === 'ACCOUNT_DISABLED') {
    const reason = errorInfo.details.reason
    return typeof reason === 'string' && reason
      ? t('Tài khoản đã bị khoá. Lý do: {reason}', { reason })
      : t('Tài khoản đã bị khoá. Vui lòng liên hệ quản trị viên')
  }
  if (errorInfo.code === 'INVALID_RESET_TOKEN') return t(INVALID_CODE_MESSAGE)
  const isTemporary = action === 'change-temporary-password'
  if (errorInfo.code === 'INVALID_CURRENT_PASSWORD') {
    return isTemporary ? t('Mật khẩu tạm không chính xác') : t('Mật khẩu hiện tại không chính xác')
  }
  if (errorInfo.code === 'PASSWORD_UNCHANGED') {
    return isTemporary ? t('Mật khẩu mới phải khác mật khẩu tạm') : t('Mật khẩu mới phải khác mật khẩu hiện tại')
  }

  // Sai email hay sai mật khẩu đều chung một câu (AUTH-FR-002)
  if (action === 'login' && errorInfo.status === 401) return t('Tài khoản hoặc mật khẩu không chính xác')
  if (errorInfo.status === 422) {
    return action === 'request-code' ? t('Email không hợp lệ') : t('Thông tin không hợp lệ. Vui lòng kiểm tra lại')
  }
  return t('Đã có lỗi xảy ra. Vui lòng thử lại sau')
}

// Câu báo lỗi khi lưu cài đặt farm, nhà, zone; overrides: câu riêng của thao tác theo mã HTTP (ví dụ 403 khi xoá farm)
export function getSettingsErrorMessage(error: unknown, overrides: Partial<Record<number, string>> = {}): string {
  const errorInfo = readApiError(error)
  if (errorInfo.status === null) return t(NETWORK_ERROR_MESSAGE)
  const override = overrides[errorInfo.status]
  if (override) return override
  if (errorInfo.status >= 500) return t(SERVER_ERROR_MESSAGE)
  if (errorInfo.status === 400 || errorInfo.status === 422) return t('Giá trị không hợp lệ. Vui lòng kiểm tra lại')
  if (errorInfo.status === 403) return t('Bạn không có quyền thực hiện thao tác này')
  if (errorInfo.status === 404) return t('Không tìm thấy, có thể đã bị xoá')
  return t('Đã có lỗi xảy ra. Vui lòng thử lại sau')
}

// Lý do đăng ký thiết bị thất bại theo mã lỗi của backend, cùng ý với web (registrationFailure.ts)
const DEVICE_REGISTER_MESSAGES: Record<string, string> = {
  INVALID_DEVICE_LABEL: 'Mã thiết bị hoặc mã kích hoạt không đúng. Kiểm tra lại cả hai mã trên nhãn dán mặt sau thiết bị.',
  DEVICE_REVOKED: 'Thiết bị này đã bị Quản trị viên thu hồi nên không kích hoạt được. Liên hệ Quản trị viên.',
  DEVICE_ALREADY_REGISTERED:
    'Thiết bị đã được đăng ký trong trang trại này. Tìm ở trang Thiết bị để dời sang chỗ khác, hoặc gỡ trước khi đăng ký lại.',
  DEVICE_IN_OTHER_FARM: 'Thiết bị đang thuộc một trang trại khác. Liên hệ Quản trị viên để gỡ khỏi trang trại đó.',
  DEVICE_RESERVED:
    'Thiết bị này đã được cấp cho kế hoạch lắp đặt của một nhà khác. Lắp ở đúng nhà đó, hoặc nhờ Quản trị viên cấp thiết bị khác.',
  ZONE_HAS_CONTROLLER: 'Khu vực này đã có Bộ điều khiển. Mỗi khu vực chỉ lắp một bộ: chọn khu vực khác, hoặc thay bộ đang có.',
  SETUP_LOCATION_NOT_ALLOWED:
    'Bạn không thiết lập được thiết bị ở vị trí này. Chỉ thiết lập được ở trang trại của mình, kỹ thuật viên ở nhà được giao.',
}

// Câu báo lỗi khi đăng ký thiết bị bằng mã trên nhãn (FARM-FR-003, Flow 1 case 3a): có mã lỗi riêng thì nói đúng lý do
export function getDeviceRegisterErrorMessage(error: unknown): string {
  const message = DEVICE_REGISTER_MESSAGES[readApiError(error).code ?? '']
  if (message) return t(message)
  return getSettingsErrorMessage(error, {
    400: t('Mã thiết bị hoặc mã kích hoạt không đúng'),
    409: t('Thiết bị đã thuộc trang trại khác hoặc đã được đăng ký'),
  })
}

// Câu báo lỗi khi dời controller sang khu vực khác (FARM-FR-007b): 400 trùng khu vực đang ở, 409 thiết bị đã gỡ
export function getDeviceMoveErrorMessage(error: unknown): string {
  // Zone vừa có Bộ điều khiển khác lắp vào trong lúc sheet mở, như câu của web
  if (readApiError(error).code === 'ZONE_HAS_CONTROLLER') {
    return t('Zone này vừa có Bộ điều khiển khác lắp vào. Mỗi Zone chỉ lắp một bộ, chọn Zone khác')
  }
  return getSettingsErrorMessage(error, {
    400: t('Thiết bị đang ở khu vực này rồi'),
    409: t('Thiết bị đã bị gỡ, không dời được'),
  })
}

// Câu báo lỗi khi gỡ thiết bị (FARM-FR-008): 409 thiết bị đã gỡ, hoặc vừa trực tuyến lại sau khi mở màn
export function getDeviceRemoveErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    409: t('Không gỡ được: thiết bị đã bị gỡ hoặc vừa trực tuyến lại. Tải lại rồi thử lại'),
  })
}

// Câu báo lỗi khi khôi phục thiết bị vừa gỡ (FARM-FR-008): 409 quá 24 giờ, mã đã đăng ký lại, hoặc thiết bị thay thế còn đang dùng
export function getDeviceRestoreErrorMessage(error: unknown): string {
  // Zone của thiết bị đã lắp Bộ điều khiển khác sau khi gỡ, như câu của web
  if (readApiError(error).code === 'ZONE_HAS_CONTROLLER') {
    return t('Không khôi phục được: Zone của thiết bị đã có Bộ điều khiển khác. Mỗi Zone chỉ lắp một bộ, gỡ bộ đó trước')
  }
  return getSettingsErrorMessage(error, {
    409: t('Không khôi phục được: đã quá 24 giờ, thiết bị đã được đăng ký lại hoặc đã có thiết bị thay'),
  })
}

// Câu báo lỗi khi khởi động lại controller từ xa (FARM-FR-013): 409 thiết bị không trực tuyến, 403 không phải nhà được giao
export function getDeviceRestartErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    409: t('Thiết bị đang không trực tuyến nên chưa nhận được lệnh. Thử lại khi thiết bị kết nối'),
    403: t('Chỉ chủ trại hoặc kỹ thuật viên được giao nhà này mới khởi động lại được'),
  })
}

// Câu báo lỗi khi đổi Wi-Fi từ xa (FARM-FR-003b); 409 là thiết bị vừa mất kết nối, màn mở luôn hướng dẫn cài lại tại chỗ
export function getWifiChangeErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    409: t('Bộ điều khiển vừa mất kết nối nên chưa nhận được Wi-Fi mới. Làm theo các bước bên dưới.'),
    501: t('Firmware của bộ điều khiển chưa nhận lệnh đổi Wi-Fi từ xa. Cài lại Wi-Fi tại chỗ theo các bước bên dưới.'),
    503: t('Máy chủ chưa gửi được lệnh xuống thiết bị. Thử lại sau ít phút.'),
    422: t('Tên hoặc mật khẩu Wi-Fi không hợp lệ.'),
    403: t('Chỉ chủ trại hoặc kỹ thuật viên được giao nhà này mới đổi được Wi-Fi'),
  })
}

// Câu báo lỗi khi gửi lại bản firmware không lên được (FARM-FR-013): 409 nói lý do bằng error.code
export function getOtaRetryErrorMessage(error: unknown): string {
  const { code } = readApiError(error)
  if (code === 'OTA_ALREADY_ON_VERSION') return t('Bộ điều khiển đã chạy bản này rồi, không cần gửi lại.')
  if (code === 'DEVICE_NOT_ONLINE') {
    return t('Thiết bị đang không trực tuyến nên chưa nhận được lệnh. Thử lại khi thiết bị kết nối')
  }
  if (code === 'OTA_NOTHING_TO_RETRY') return t('Không còn bản cập nhật nào để gửi lại.')
  if (code === 'OTA_ROLLOUT_CANCELLED' || code === 'OTA_IMAGE_GONE') {
    return t('Bản cập nhật này đã bị huỷ hoặc không còn trong kho. Nhờ Quản trị viên gửi bản khác.')
  }
  if (code === 'OTA_IN_ROLLOUT') return t('Bộ điều khiển đang trong một đợt cập nhật khác. Chờ đợt đó xong.')
  return getSettingsErrorMessage(error, {
    409: t('Bản cập nhật vừa thay đổi. Tải lại rồi thử lại.'),
    503: t('Máy chủ chưa gửi được lệnh xuống thiết bị. Thử lại sau ít phút.'),
    403: t('Chỉ chủ trại hoặc kỹ thuật viên được giao nhà này mới gửi lại được'),
  })
}

// Câu báo lỗi khi sửa hoặc xoá nhà, khu vực (FARM-FR-002): 409 phân biệt trùng tên với còn thiết bị đang dùng theo mã lỗi
export function getStructureErrorMessage(error: unknown, target: 'house' | 'zone'): string {
  const { code } = readApiError(error)
  if (code === 'HAS_ACTIVE_DEVICES') {
    return target === 'house'
      ? t('Nhà còn thiết bị đang dùng. Gỡ các thiết bị trước khi xoá')
      : t('Khu vực còn bộ điều khiển đang dùng. Gỡ bộ điều khiển trước khi xoá')
  }
  return getSettingsErrorMessage(error, {
    409: target === 'house' ? t('Trang trại đã có nhà tên này') : t('Nhà đã có khu vực tên này'),
    400: target === 'house' ? t('Số tầng không được thấp hơn tầng cao nhất đang có khu vực') : t('Tầng vượt quá số tầng của nhà'),
  })
}
