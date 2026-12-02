import type { SpeakerWindow } from '@/types'
import { t } from '@/utils/i18n.utils'

// Firmware có tối đa 2 khung giờ phát, theo giờ tròn (AudioManager::updateSchedule), cùng luật với backend và web
export const MAX_SPEAKER_WINDOWS = 2
// Âm lượng DFPlayer: số nguyên 0–30 (api-spec, backend kiểm cùng khoảng)
export const MAX_SPEAKER_VOLUME = 30
// Lịch mặc định của firmware (Config.h SPEAKER_WINDOW_*): dùng khi controller chưa từng được đặt lịch, như web
export const FIRMWARE_DEFAULT_WINDOWS: readonly SpeakerWindow[] = [
  { start: '05:00', end: '07:00' },
  { start: '17:00', end: '19:00' },
]
// Khung thêm mới, như web
export const NEW_SPEAKER_WINDOW: SpeakerWindow = { start: '17:00', end: '19:00' }

// Giờ tròn "HH:00"; 24 → "24:00" (giờ kết thúc cuối ngày)
export function formatSpeakerHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

// Giờ bắt đầu chọn được: 00:00 … 23:00; giờ kết thúc: 01:00 … 24:00
export const SPEAKER_START_HOURS: readonly string[] = Array.from({ length: 24 }, (_, hour) => formatSpeakerHour(hour))
export const SPEAKER_END_HOURS: readonly string[] = Array.from({ length: 24 }, (_, hour) => formatSpeakerHour(hour + 1))

// Lỗi đầu tiên của các khung giờ, không lỗi thì null. Chuỗi "HH:00" cùng độ dài nên so chữ là so giờ
export function getSpeakerWindowsError(windows: readonly SpeakerWindow[]): string | null {
  if (windows.length === 0) return t('Cần ít nhất 1 khung giờ. Muốn tắt hẳn thì tắt "Phát theo lịch"')
  if (windows.length > MAX_SPEAKER_WINDOWS) {
    return t('Bộ điều khiển chỉ hỗ trợ tối đa {count} khung giờ', { count: MAX_SPEAKER_WINDOWS })
  }
  const invalidIndex = windows.findIndex(window => window.start >= window.end)
  if (invalidIndex >= 0) return t('Khung {index}: giờ bắt đầu phải trước giờ kết thúc', { index: invalidIndex + 1 })
  return null
}

// Âm lượng gõ vào: số nguyên 0–30, sai thì null
export function parseSpeakerVolume(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const volume = Number(trimmed)
  return volume <= MAX_SPEAKER_VOLUME ? volume : null
}

// Tên file trên thẻ SD theo số thứ tự của bài: 2 → 0002.mp3
export function getSdFileName(trackNumber: number): string {
  return `${String(trackNumber).padStart(4, '0')}.mp3`
}

// Các khung giờ trên một dòng: "05:00–07:00 · 17:00–19:00"
export function formatSpeakerWindows(windows: readonly SpeakerWindow[]): string {
  return windows.map(window => `${window.start}–${window.end}`).join(' · ')
}
