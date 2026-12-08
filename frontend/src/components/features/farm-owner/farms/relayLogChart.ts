// Logic thuần của tab Nhật ký relay: khoảng thời gian, gom số lần đổi theo giờ, giờ mất kết nối
import type { RelayLogEntry, RelayLogHourly } from '@/apis/farm-owner/analytics.api'

export type RelayLogRange = '24h' | '3d' | '7d'
export const RELAY_LOG_RANGES: RelayLogRange[] = ['24h', '3d', '7d']

// Relay có hạn mức đóng cắt; loa chỉ có trong bảng
export const BUDGET_RELAYS = ['misting', 'ventilation'] as const
export type BudgetRelay = typeof BUDGET_RELAYS[number]

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const RANGE_DAYS: Record<RelayLogRange, number> = { '24h': 1, '3d': 3, '7d': 7 }

// Khoảng gửi backend, tính tới lúc chọn (backend nhận ngày giờ ISO có múi giờ)
export function rangeBounds(range: RelayLogRange, now = Date.now()): { from: string; to: string } {
  return { from: new Date(now - RANGE_DAYS[range] * DAY_MS).toISOString(), to: new Date(now).toISOString() }
}

// Ngày theo giờ Việt Nam, yyyy-mm-dd (en-CA viết đúng dạng này)
const VIETNAM_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' })

// Ngày rà soát mặc định và ngày muộn nhất chọn được: hôm qua theo giờ Việt Nam
export function yesterdayInVietnam(now = Date.now()): string {
  return VIETNAM_DATE.format(now - DAY_MS)
}

export type RelayDayKind = 'today' | 'yesterday' | 'earlier'
export interface RelayDayGroup { day: string; kind: RelayDayKind; entries: RelayLogEntry[] }

// Các lần đổi (mới nhất trước) gom theo ngày giờ Việt Nam, giữ thứ tự; day là yyyy-mm-dd
export function groupByVietnamDay(entries: RelayLogEntry[], now = Date.now()): RelayDayGroup[] {
  const today = VIETNAM_DATE.format(now)
  const yesterday = VIETNAM_DATE.format(now - DAY_MS)
  const groups: RelayDayGroup[] = []
  for (const entry of entries) {
    const day = VIETNAM_DATE.format(new Date(entry.at))
    const last = groups[groups.length - 1]
    if (last?.day === day) last.entries.push(entry)
    else groups.push({ day, kind: day === today ? 'today' : day === yesterday ? 'yesterday' : 'earlier', entries: [entry] })
  }
  return groups
}

// Thời gian bật của rà soát (giây) → giờ và phút, để màn ghép chữ
export function onDuration(seconds: number): { hours: number; minutes: number } {
  const minutes = Math.round(seconds / 60)
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 }
}

export interface RelaySeries {
  auto: number[]
  manual: number[]
  forced: number[]
  // Tổng lần tự động trong khoảng, so với hạn mức mỗi ngày × số ngày
  autoTotal: number
}

export interface RelayChart {
  // Giờ đầu mỗi cột (ISO), đủ mọi giờ của khoảng
  slots: string[]
  series: Record<BudgetRelay, RelaySeries>
  // Mã thiết bị mất kết nối ở mỗi cột; mảng rỗng = có kết nối
  offline: string[][]
  days: number
}

const emptySeries = (length: number): RelaySeries => ({
  auto: new Array<number>(length).fill(0),
  manual: new Array<number>(length).fill(0),
  forced: new Array<number>(length).fill(0),
  autoTotal: 0,
})

// Mỗi giờ một cột (giờ không có dòng là 0); khoảng offline trùng giờ nào thì tô cột đó
export function buildRelayChart(hourly: RelayLogHourly): RelayChart {
  const start = Math.floor(Date.parse(hourly.from) / HOUR_MS) * HOUR_MS
  const end = Date.parse(hourly.to)
  const length = Math.max(1, Math.ceil((end - start) / HOUR_MS))
  const slots = Array.from({ length }, (_, index) => new Date(start + index * HOUR_MS).toISOString())
  const series: Record<BudgetRelay, RelaySeries> = { misting: emptySeries(length), ventilation: emptySeries(length) }

  for (const hour of hourly.hours) {
    if (hour.relay === 'speaker') continue
    const index = Math.floor((Date.parse(hour.hour) - start) / HOUR_MS)
    if (index < 0 || index >= length) continue
    const target = series[hour.relay]
    target.auto[index] += hour.auto
    target.manual[index] += hour.manual
    target.forced[index] += hour.forced
    target.autoTotal += hour.auto
  }

  const offline: string[][] = Array.from({ length }, () => [])
  for (const span of hourly.offline) {
    const spanStart = Math.max(Date.parse(span.from), start)
    const spanEnd = span.to ? Date.parse(span.to) : end
    if (spanEnd <= spanStart) continue
    const first = Math.floor((spanStart - start) / HOUR_MS)
    const last = Math.min(length - 1, Math.ceil((spanEnd - start) / HOUR_MS) - 1)
    for (let index = first; index <= last; index++) {
      const deviceId = span.device_id ?? ''
      if (!offline[index].includes(deviceId)) offline[index].push(deviceId)
    }
  }

  // Số ngày của khoảng đã chọn (không tính phần làm tròn xuống giờ), để hạn mức là budget_per_day × số ngày
  return { slots, series, offline, days: (end - Date.parse(hourly.from)) / DAY_MS }
}
