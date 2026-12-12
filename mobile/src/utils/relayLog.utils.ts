import type { RelayChange, RelayChangeCause, RelayHourCount, User } from '@/types'
import { getVietnamDate, getVietnamDayStart } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

// Nhật ký relay chỉ đọc được 7 ngày một lần (api-spec /analytics/relay-log): chip ngày là hôm nay và 6 ngày trước
export const RELAY_LOG_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000
const HOURS_PER_DAY = 24

// Các ngày giờ Việt Nam có chip, hôm nay trước, dạng YYYY-MM-DD
export function getRelayLogDates(now: number = Date.now()): string[] {
  return Array.from({ length: RELAY_LOG_DAYS }, (_, index) => getVietnamDate(now - index * DAY_MS))
}

// Khoảng gửi API cho một ngày giờ Việt Nam: từ 00:00 tới 00:00 hôm sau, hôm nay thì tới bây giờ (backend nhận ngày giờ ISO)
export function getDayRange(date: string, now: number = Date.now()): { from: string; to: string } {
  const start = Date.parse(`${date}T00:00:00+07:00`)
  const end = Math.min(start + DAY_MS, now)
  return { from: new Date(start).toISOString(), to: new Date(Math.max(end, start)).toISOString() }
}

const CAUSE_LABELS: Record<RelayChangeCause, string> = {
  AUTO: 'Tự động',
  MANUAL: 'Điều khiển tay',
  OVERRIDE_END: 'Hết điều khiển tay',
  SAFE_STATE: 'Chế độ an toàn',
  MISTING_LATCH: 'Khoá phun sương',
}

export function getRelayCauseLabel(cause: RelayChangeCause): string {
  return t(CAUSE_LABELS[cause])
}

// Lần đổi do hệ thống ép (an toàn khi mẫu cũ hay cảm biến lỗi, khoá phun khi phun không hiệu quả): một sự cố, hiện cam
export function isForcedCause(cause: RelayChangeCause): boolean {
  return cause === 'SAFE_STATE' || cause === 'MISTING_LATCH'
}

// Theo nguyên nhân của một relay trong rà soát: "Tự động 12 · Điều khiển tay 2", bỏ nguyên nhân 0 lần
export function formatCauseCounts(byCause: Partial<Record<RelayChangeCause, number>>): string {
  return (Object.keys(CAUSE_LABELS) as RelayChangeCause[])
    .filter(cause => (byCause[cause] ?? 0) > 0)
    .map(cause => `${getRelayCauseLabel(cause)} ${byCause[cause]}`)
    .join(' · ')
}

export interface HourBar {
  // Giờ Việt Nam 0–23 của cột
  hour: number
  auto: number
  manual: number
  forced: number
}

// 24 cột giờ Việt Nam của một relay trong ngày từ các dòng theo giờ của backend (giờ tròn UTC; Việt Nam lệch 7 giờ tròn nên mỗi
// giờ UTC rơi trọn vào một giờ Việt Nam); giờ không có dòng là 0
export function getHourBars(hours: readonly RelayHourCount[], relay: RelayHourCount['relay'], date: string): HourBar[] {
  const dayStart = getVietnamDayStart(Date.parse(`${date}T12:00:00+07:00`))
  const bars: HourBar[] = Array.from({ length: HOURS_PER_DAY }, (_, hour) => ({ hour, auto: 0, manual: 0, forced: 0 }))
  for (const row of hours) {
    if (row.relay !== relay) continue
    const hour = Math.floor((Date.parse(row.hour) - dayStart) / (DAY_MS / HOURS_PER_DAY))
    if (hour < 0 || hour >= HOURS_PER_DAY) continue
    bars[hour].auto += row.auto
    bars[hour].manual += row.manual
    bars[hour].forced += row.forced
  }
  return bars
}

// Dòng phụ của một lần đổi: số đo và nhu cầu lúc đổi tự động, người chỉnh và hạn khi chỉnh tay; thiếu số thì bỏ
export function getRelayChangeDetails(change: RelayChange, formatTime: (isoDate: string) => string): string | null {
  if (change.cause === 'MANUAL' && change.override) {
    const name = change.override.by_name ?? '_'
    return t('{name}, tới {time}', { name, time: formatTime(change.override.expires_at) })
  }
  if (change.cause !== 'AUTO') return null
  const parts: string[] = []
  if (typeof change.temperature === 'number') parts.push(`${change.temperature.toFixed(1)}°C`)
  if (typeof change.humidity === 'number') parts.push(`${Math.round(change.humidity)}%`)
  if (typeof change.demand_pct === 'number') parts.push(t('nhu cầu {value}%', { value: Math.round(change.demand_pct) }))
  if (typeof change.compensation_pct === 'number' && change.compensation_pct !== 0) {
    const sign = change.compensation_pct > 0 ? '+' : ''
    parts.push(t('bù thời tiết {value}', { value: `${sign}${Math.round(change.compensation_pct)}` }))
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

// Nơi xử lý đề xuất hệ số do rà soát đóng cắt mở (ANALYTICS-FR-019): chuyên gia duyệt ở Việc chờ (nhóm Cần duyệt), chủ trại xem ở
// Hoạt động chuyên gia, tab Hệ số; kỹ thuật viên không có trang nào để mở nên null (nút ẩn)
export function getProposalsTarget(user: User | null) {
  if (canPerform(user, 'viewExpertQueue')) return { pathname: '/pending-tasks' as const, params: { group: 'approve' } }
  if (!canPerform(user, 'viewExpertActivity')) return null
  return { pathname: '/(tabs)/profile/expert-activity' as const, params: { tab: 'proposals' } }
}
