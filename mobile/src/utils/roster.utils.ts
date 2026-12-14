import type { House, RosterShift } from '@/types'
import { t } from '@/utils/i18n.utils'

// Thứ trong tuần theo thứ tự hiện (thứ Hai trước); số như backend: 0 = Chủ nhật … 6 = thứ Bảy
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const
const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const
const ROLE_LABELS: Record<RosterShift['role'], string> = { PRIMARY: 'Trực chính', BACKUP: 'Trực phụ' }
const MINUTES_PER_DAY = 24 * 60
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY
const MS_PER_MINUTE = 60 * 1000
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE
// Lịch trực tính theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè)
const VIETNAM_OFFSET_MS = 7 * 60 * MS_PER_MINUTE

// "HH:mm" → số phút từ 00:00
function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

// Ca qua nửa đêm: giờ kết thúc trước giờ bắt đầu
export function isOvernightShift(shift: Pick<RosterShift, 'start' | 'end'>): boolean {
  return toMinutes(shift.end) < toMinutes(shift.start)
}

// Tên ngày ngắn: CN, T2…T7
export function getRosterDayLabel(weekday: number): string {
  return t(DAY_LABELS[weekday] ?? '_')
}

// Chính hoặc phụ
export function getRosterRoleLabel(role: RosterShift['role']): string {
  return t(ROLE_LABELS[role])
}

// Giờ của ca: "07:00–17:00", ca qua nửa đêm thêm "(qua đêm)"
export function formatShiftHours(shift: Pick<RosterShift, 'start' | 'end'>): string {
  const overnight = isOvernightShift(shift) ? ` (${t('qua đêm')})` : ''
  return `${shift.start}–${shift.end}${overnight}`
}

// Một ca một dòng, như web: các ngày (thứ Hai trước) · giờ · trực chính / phụ
export function formatShiftLine(shift: RosterShift): string {
  const days = WEEK_ORDER.filter(day => shift.weekdays.includes(day))
    .map(getRosterDayLabel)
    .join(', ')
  return `${days} · ${formatShiftHours(shift)} · ${getRosterRoleLabel(shift.role)}`
}

// Phút trong tuần theo giờ Việt Nam: thứ × 1440 + phút trong ngày (0 = 00:00 Chủ nhật)
function getVietnamWeekMinute(time: number): number {
  const date = new Date(time + VIETNAM_OFFSET_MS)
  return date.getUTCDay() * MINUTES_PER_DAY + date.getUTCHours() * 60 + date.getUTCMinutes()
}

// Một lần ca diễn ra trong tuần: [bắt đầu, kết thúc) theo phút trong tuần. Ca qua đêm của thứ Bảy tràn sang Chủ nhật thì cắt
// làm hai, phần đuôi (isTail) không phải lúc ca bắt đầu
interface WeeklyInterval {
  start: number
  end: number
  isTail: boolean
}

// Độ dài ca tính bằng phút; ca qua nửa đêm cộng thêm một ngày
function getShiftDurationMinutes(shift: Pick<RosterShift, 'start' | 'end'>): number {
  const start = toMinutes(shift.start)
  const end = toMinutes(shift.end)
  return end > start ? end - start : end + MINUTES_PER_DAY - start
}

function getWeeklyIntervals(shift: RosterShift): WeeklyInterval[] {
  const duration = getShiftDurationMinutes(shift)
  return shift.weekdays.flatMap(day => {
    const intervalStart = day * MINUTES_PER_DAY + toMinutes(shift.start)
    const intervalEnd = intervalStart + duration
    if (intervalEnd <= MINUTES_PER_WEEK) return [{ start: intervalStart, end: intervalEnd, isTail: false }]
    return [
      { start: intervalStart, end: MINUTES_PER_WEEK, isTail: false },
      { start: 0, end: intervalEnd - MINUTES_PER_WEEK, isTail: true },
    ]
  })
}

// Một ca cụ thể của một nhà: lúc bắt đầu, kết thúc (mốc thời gian ms)
export interface ShiftOccurrence {
  house: House
  shift: RosterShift
  startsAt: number
  endsAt: number
}

// Ca đang diễn ra (nếu có) và ca kế tiếp sắp bắt đầu trong các ca của mọi nhà được giao, theo giờ Việt Nam
export function findCurrentAndNextShift(
  houses: readonly House[],
  now: number,
): { current: ShiftOccurrence | null; next: ShiftOccurrence | null } {
  // Làm tròn xuống đầu phút để mốc của ca rơi đúng phút
  const minuteStart = now - (now % MS_PER_MINUTE)
  const nowMinute = getVietnamWeekMinute(minuteStart)
  let current: ShiftOccurrence | null = null
  let next: ShiftOccurrence | null = null
  let nextDelay = Number.POSITIVE_INFINITY

  for (const house of houses) {
    for (const shift of house.roster ?? []) {
      const duration = getShiftDurationMinutes(shift)
      for (const interval of getWeeklyIntervals(shift)) {
        if (!current && interval.start <= nowMinute && nowMinute < interval.end) {
          // Phần đuôi của ca qua đêm thứ Bảy: ca bắt đầu từ tối thứ Bảy, trước 00:00 Chủ nhật
          const startedMinutesAgo = interval.isTail
            ? nowMinute + MINUTES_PER_DAY - toMinutes(shift.start)
            : nowMinute - interval.start
          const startsAt = minuteStart - startedMinutesAgo * MS_PER_MINUTE
          current = { house, shift, startsAt, endsAt: startsAt + duration * MS_PER_MINUTE }
        }
        if (interval.isTail) continue
        const delay = interval.start > nowMinute ? interval.start - nowMinute : interval.start - nowMinute + MINUTES_PER_WEEK
        if (delay < nextDelay) {
          nextDelay = delay
          const startsAt = minuteStart + delay * MS_PER_MINUTE
          next = { house, shift, startsAt, endsAt: startsAt + duration * MS_PER_MINUTE }
        }
      }
    }
  }
  return { current, next }
}

// Ngày của một ca so với hôm nay (giờ Việt Nam): "hôm nay", "ngày mai", hoặc tên ngày (T5)
export function formatShiftDay(startsAt: number, now: number): string {
  const dayDiff = Math.floor((startsAt + VIETNAM_OFFSET_MS) / MS_PER_DAY) - Math.floor((now + VIETNAM_OFFSET_MS) / MS_PER_DAY)
  if (dayDiff === 0) return t('hôm nay')
  if (dayDiff === 1) return t('ngày mai')
  return getRosterDayLabel(new Date(startsAt + VIETNAM_OFFSET_MS).getUTCDay())
}

// Các ngày theo thứ tự hiện trên chip chọn ngày (thứ Hai trước)
export const ROSTER_WEEKDAYS: readonly number[] = WEEK_ORDER

// Bản nháp một ca trong bảng thêm, sửa ca: chưa chọn người thì technician_id rỗng
export type RosterShiftDraft = RosterShift

// Lỗi của bản nháp trước khi lưu, như backend kiểm (AUTH-FR-014): có người, có ngày, giờ HH:mm hợp lệ, bắt đầu khác kết thúc
// (kết thúc trước bắt đầu là ca qua đêm, hợp lệ); null là được
export function getShiftDraftError(draft: RosterShiftDraft): string | null {
  if (!draft.technician_id) return t('Chọn kỹ thuật viên cho ca')
  if (draft.weekdays.length === 0) return t('Chọn ít nhất một ngày trong tuần')
  const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  if (!isTime(draft.start) || !isTime(draft.end)) return t('Chọn giờ bắt đầu và giờ kết thúc')
  if (draft.start === draft.end) return t('Giờ kết thúc phải khác giờ bắt đầu')
  return null
}

// Hai ca cùng vai không được chồng giờ (backend trả 400): ca nháp chồng lên ca nào khác cùng vai trong lịch, bỏ qua chính dòng
// đang sửa (editingIndex)
export function hasOverlappingShift(shifts: readonly RosterShift[], draft: RosterShift, editingIndex: number | null): boolean {
  const draftIntervals = getWeeklyIntervals(draft)
  return shifts.some(
    (shift, index) =>
      index !== editingIndex &&
      shift.role === draft.role &&
      getWeeklyIntervals(shift).some(interval =>
        draftIntervals.some(draftInterval => interval.start < draftInterval.end && draftInterval.start < interval.end),
      ),
  )
}

// Có nhà nào đã xếp ca cho kỹ thuật viên chưa
export function hasAnyShift(houses: readonly House[]): boolean {
  return houses.some(house => (house.roster?.length ?? 0) > 0)
}
