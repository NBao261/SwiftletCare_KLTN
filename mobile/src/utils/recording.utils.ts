import type { RecordedSegment, RecordedSession } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'

// Bản ghi giữ 15 ngày (Report 3 BR-36): chỉ cho chọn 15 ngày gần nhất, như web
export const REPLAY_DAYS = 15
const DAY_MS = 24 * 60 * 60 * 1000

// Ngày giờ Việt Nam YYYY-MM-DD của những ngày còn bản ghi, hôm nay trước
export function getReplayDates(now: number = Date.now()): string[] {
  return Array.from({ length: REPLAY_DAYS }, (_, index) => getVietnamDate(now - index * DAY_MS))
}

interface TimeRange {
  start: number
  end: number
}

const getWindow = (session: RecordedSession): TimeRange => ({ start: Date.parse(session.start), end: Date.parse(session.end) })

export interface TimelinePart {
  leftPct: number
  widthPct: number
  // true: có hình; false: camera không đẩy hình (mất kết nối, nút AI tắt)
  isRecorded: boolean
}

// Thanh thời gian của phiên: đoạn có hình xen chỗ trống, theo phần trăm của khung giờ
export function getTimelineParts(session: RecordedSession): TimelinePart[] {
  const window = getWindow(session)
  const length = window.end - window.start
  if (length <= 0) return []
  const toPart = (from: number, to: number, isRecorded: boolean): TimelinePart => ({
    leftPct: ((from - window.start) / length) * 100,
    widthPct: ((to - from) / length) * 100,
    isRecorded,
  })
  const spans = session.spans
    .map(span => ({ start: Date.parse(span.start), end: Date.parse(span.end) }))
    .sort((first, second) => first.start - second.start)
  const parts: TimelinePart[] = []
  let cursor = window.start
  for (const span of spans) {
    if (span.start > cursor) parts.push(toPart(cursor, span.start, false))
    if (span.end > cursor) parts.push(toPart(Math.max(span.start, cursor), span.end, true))
    cursor = Math.max(cursor, span.end)
  }
  if (cursor < window.end) parts.push(toPart(cursor, window.end, false))
  return parts
}

export interface SegmentStart {
  segment: RecordedSegment
  start: number
  end: number
  // Giây cần tua trong đoạn để tới đúng mốc
  offsetSec: number
}

// Các đoạn của phiên theo giờ bắt đầu
export function getSortedSegments(session: RecordedSession): RecordedSegment[] {
  return [...session.segments].sort((first, second) => Date.parse(first.start) - Date.parse(second.start))
}

// Đoạn phát từ một mốc: đoạn chứa mốc, hoặc đoạn kế tiếp nếu mốc rơi vào chỗ trống; hết đoạn thì null
export function findSegmentFrom(session: RecordedSession, atMs: number): SegmentStart | null {
  const found = getSortedSegments(session)
    .map(segment => ({ segment, start: Date.parse(segment.start), end: Date.parse(segment.end) }))
    .find(item => atMs < item.end)
  return found ? { ...found, offsetSec: Math.max(0, atMs - found.start) / 1000 } : null
}

// Vị trí của một mốc trên thanh (0–100)
export function getPositionPct(session: RecordedSession, atMs: number): number {
  const window = getWindow(session)
  const length = window.end - window.start
  if (length <= 0) return 0
  return Math.min(100, Math.max(0, ((atMs - window.start) / length) * 100))
}

// Mốc thời gian ứng với một vị trí trên thanh (0–100)
export function getTimeAtPct(session: RecordedSession, pct: number): number {
  const window = getWindow(session)
  return window.start + ((window.end - window.start) * Math.min(100, Math.max(0, pct))) / 100
}

// Phiên có hình không (spans rỗng: chưa tới giờ, nút AI tắt, chưa lên kho hoặc quá 15 ngày)
export function hasRecording(session: RecordedSession | undefined): boolean {
  return (session?.spans.length ?? 0) > 0 && (session?.segments.length ?? 0) > 0
}
