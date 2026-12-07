// Mất kết nối ngắn rồi có lại không làm ngày thiếu dữ liệu; quá mức này mới thiếu
export const MAX_MISSING_DATA_MS = 2 * 3_600_000

// Bộ điều khiển im lặng quá mức này là mất kết nối
export const OFFLINE_THRESHOLD_MS = 30_000

export interface TimeSpan { start: number; end: number }

// Tổng các khoảng trống dài hơn gapMs giữa các mốc có số đo (đã sắp tăng), tính cả đầu và cuối kỳ
export function missingMs(times: number[], start: number, end: number, gapMs: number): number {
  let missing = 0
  let previous = start
  for (const time of [...times, end]) {
    if (time - previous > gapMs) missing += time - previous
    previous = Math.max(previous, time)
  }
  return missing
}

// Hợp các khoảng trong [start, end): hai camera cùng mất kết nối một lúc chỉ tính một lần
export function coveredMs(spans: TimeSpan[], start: number, end: number): number {
  const clipped = spans
    .map(s => ({ start: Math.max(s.start, start), end: Math.min(s.end, end) }))
    .filter(s => s.end > s.start)
    .sort((a, b) => a.start - b.start)
  let total = 0
  let reach = start
  for (const s of clipped) {
    if (s.end <= reach) continue
    total += s.end - Math.max(s.start, reach)
    reach = s.end
  }
  return total
}
