import { t } from '@/utils/i18n.utils'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Độ dài mật khẩu mới — đúng luật backend (8–72 trong api-spec; 72 là giới hạn của bcrypt)
export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72

// Email đúng dạng
export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}

// Câu quy tắc mật khẩu theo ngôn ngữ đang chọn
export function getPasswordRule(): string {
  return t('Tối thiểu {count} ký tự', { count: PASSWORD_MIN_LENGTH })
}

// Câu báo khi mật khẩu mới sai độ dài backend nhận, đúng thì null — dùng chung cho đặt lại và đổi mật khẩu
export function getNewPasswordError(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return getPasswordRule()
  if (password.length > PASSWORD_MAX_LENGTH) return t('Tối đa {max} ký tự', { max: PASSWORD_MAX_LENGTH })
  return null
}

const CLOCK_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

// Giờ dạng HH:MM 24 giờ, như quiet_hours của backend ("22:00", "06:00")
export function isValidClockTime(value: string): boolean {
  return CLOCK_TIME_PATTERN.test(value.trim())
}
