import type { RecordedSegment, RecordedSession } from '@/apis/shared/stream.api'

// Bản ghi giữ 15 ngày (Report 3 BR-36): chỉ cho chọn 15 ngày gần nhất
export const REPLAY_DAYS = 15
const DAY_MS = 86_400_000
const VN_OFFSET_MS = 7 * 3_600_000

// Ngày giờ Việt Nam 'YYYY-MM-DD' của những ngày còn bản ghi, hôm nay trước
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

export interface SegmentStart { segment: RecordedSegment; start: number; end: number; offsetSec: number }

// Đoạn phát từ một mốc: đoạn chứa mốc thì tua tới đúng giây, rơi vào chỗ trống thì đầu đoạn kế, hết hình thì null.
// Mốc ở cuối một đoạn là đoạn kế, nên hết đoạn thì gọi lại với giờ kết thúc để phát tiếp
export function segmentFrom(session: RecordedSession, atMs: number): SegmentStart | null {
  const found = session.segments
    .map(segment => ({ segment, start: Date.parse(segment.start), end: Date.parse(segment.end) }))
    .sort((a, b) => a.start - b.start)
    .find(item => atMs < item.end)
  return found ? { ...found, offsetSec: Math.max(0, atMs - found.start) / 1000 } : null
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
