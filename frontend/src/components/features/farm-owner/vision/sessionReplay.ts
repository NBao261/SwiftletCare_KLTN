import type { RecordedSession } from '@/apis/shared/stream.api'

// Bản ghi giữ 7 ngày (Report 3 BR-36): chỉ cho chọn 7 ngày gần nhất
export const REPLAY_DAYS = 7
const DAY_MS = 86_400_000
const VN_OFFSET_MS = 7 * 3_600_000

// Ngày giờ Việt Nam 'YYYY-MM-DD' của 7 ngày gần nhất, hôm nay trước
export function replayDates(now = Date.now()): string[] {
  return Array.from({ length: REPLAY_DAYS }, (_, index) => new Date(now + VN_OFFSET_MS - index * DAY_MS).toISOString().slice(0, 10))
}

interface Range { start: number; end: number }

const rangeOf = (session: RecordedSession): Range => ({ start: Date.parse(session.start), end: Date.parse(session.end) })
const spansOf = (session: RecordedSession): Range[] =>
  session.spans.map(span => ({ start: Date.parse(span.start), end: Date.parse(span.end) })).sort((a, b) => a.start - b.start)

export interface TimelinePart { leftPct: number; widthPct: number; recorded: boolean }

// Thanh thời gian của phiên: đoạn có hình xen chỗ trống, theo phần trăm của khung
export function timelineParts(session: RecordedSession): TimelinePart[] {
  const window = rangeOf(session)
  const length = window.end - window.start
  if (length <= 0) return []
  const toPart = (from: number, to: number, recorded: boolean): TimelinePart =>
    ({ leftPct: ((from - window.start) / length) * 100, widthPct: ((to - from) / length) * 100, recorded })
  const parts: TimelinePart[] = []
  let cursor = window.start
  for (const span of spansOf(session)) {
    if (span.start > cursor) parts.push(toPart(cursor, span.start, false))
    parts.push(toPart(Math.max(span.start, cursor), span.end, true))
    cursor = Math.max(cursor, span.end)
  }
  if (cursor < window.end) parts.push(toPart(cursor, window.end, false))
  return parts
}

// Đoạn phát được từ một mốc: trong đoạn có hình thì phát từ mốc đó tới hết đoạn, rơi vào chỗ trống thì sang đoạn kế
export function playableFrom(session: RecordedSession, atMs: number): Range | null {
  const span = spansOf(session).find(item => atMs < item.end)
  return span ? { start: Math.max(atMs, span.start), end: span.end } : null
}

// Vị trí của một mốc trên thanh (0–100) và ngược lại
export function positionPct(session: RecordedSession, atMs: number): number {
  const window = rangeOf(session)
  return Math.min(100, Math.max(0, ((atMs - window.start) / (window.end - window.start)) * 100))
}

export function timeAtPct(session: RecordedSession, pct: number): number {
  const window = rangeOf(session)
  return window.start + ((window.end - window.start) * Math.min(100, Math.max(0, pct))) / 100
}

// /get của playback server MediaMTX: fMP4 trình duyệt phát thẳng; token 60 giây chỉ cần còn hạn lúc mở
export function playbackUrl(base: string, path: string, token: string, range: Range): string {
  const query = new URLSearchParams({
    path,
    start: new Date(range.start).toISOString(),
    duration: String(Math.max(1, Math.round((range.end - range.start) / 1000))),
    format: 'fmp4',
    token,
  })
  return `${base.replace(/\/$/, '')}/get?${query}`
}
