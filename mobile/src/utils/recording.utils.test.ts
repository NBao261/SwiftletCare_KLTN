import { describe, expect, it } from '@jest/globals'
import type { RecordedSession } from '@/types'
import {
  REPLAY_DAYS,
  findSegmentFrom,
  getPositionPct,
  getReplayDates,
  getTimeAtPct,
  getTimelineParts,
  hasRecording,
} from '@/utils/recording.utils'

// Phiên 05:00–06:00 giờ Việt Nam: có hình 05:00–05:20 và 05:40–06:00, hai đoạn 10 phút lên kho
const SESSION: RecordedSession = {
  session: 'MORNING_EXIT',
  start: '2026-12-07T05:00:00+07:00',
  end: '2026-12-07T06:00:00+07:00',
  spans: [
    { start: '2026-12-07T05:40:00+07:00', end: '2026-12-07T06:00:00+07:00' },
    { start: '2026-12-07T05:00:00+07:00', end: '2026-12-07T05:20:00+07:00' },
  ],
  segments: [
    { start: '2026-12-07T05:40:00+07:00', end: '2026-12-07T05:50:00+07:00', url: 'https://kho/b.mp4' },
    { start: '2026-12-07T05:00:00+07:00', end: '2026-12-07T05:10:00+07:00', url: 'https://kho/a.mp4' },
  ],
}

describe('getReplayDates', () => {
  it('trả 15 ngày giờ Việt Nam, hôm nay trước', () => {
    // 20:00 UTC ngày 08 là 03:00 ngày 09 giờ Việt Nam
    const dates = getReplayDates(Date.parse('2026-12-08T20:00:00Z'))
    expect(dates).toHaveLength(REPLAY_DAYS)
    expect(dates[0]).toBe('2026-12-09')
    expect(dates[1]).toBe('2026-12-08')
  })
})

describe('getTimelineParts', () => {
  it('xen đoạn có hình và chỗ trống theo phần trăm khung giờ', () => {
    const parts = getTimelineParts(SESSION).map(part => ({
      left: Math.round(part.leftPct),
      width: Math.round(part.widthPct),
      isRecorded: part.isRecorded,
    }))
    expect(parts).toEqual([
      { left: 0, width: 33, isRecorded: true },
      { left: 33, width: 33, isRecorded: false },
      { left: 67, width: 33, isRecorded: true },
    ])
  })

  it('phiên không có hình là một chỗ trống cả khung', () => {
    expect(getTimelineParts({ ...SESSION, spans: [] })).toEqual([{ leftPct: 0, widthPct: 100, isRecorded: false }])
  })
})

describe('findSegmentFrom', () => {
  it('mốc trong một đoạn: đoạn đó và số giây cần tua', () => {
    const found = findSegmentFrom(SESSION, Date.parse('2026-12-07T05:05:00+07:00'))
    expect(found?.segment.url).toBe('https://kho/a.mp4')
    expect(found?.offsetSec).toBe(300)
  })

  it('mốc ở chỗ trống: đoạn kế tiếp từ đầu', () => {
    const found = findSegmentFrom(SESSION, Date.parse('2026-12-07T05:25:00+07:00'))
    expect(found?.segment.url).toBe('https://kho/b.mp4')
    expect(found?.offsetSec).toBe(0)
  })

  it('sau đoạn cuối thì hết', () => {
    expect(findSegmentFrom(SESSION, Date.parse('2026-12-07T05:55:00+07:00'))).toBeNull()
  })
})

describe('getPositionPct / getTimeAtPct', () => {
  it('đổi qua lại giữa mốc và vị trí, giới hạn trong 0–100', () => {
    const at = Date.parse('2026-12-07T05:30:00+07:00')
    expect(getPositionPct(SESSION, at)).toBe(50)
    expect(getTimeAtPct(SESSION, 50)).toBe(at)
    expect(getPositionPct(SESSION, Date.parse('2026-12-07T07:00:00+07:00'))).toBe(100)
    expect(getTimeAtPct(SESSION, -10)).toBe(Date.parse(SESSION.start))
  })
})

describe('hasRecording', () => {
  it('cần cả khoảng có hình và đoạn trên kho', () => {
    expect(hasRecording(SESSION)).toBe(true)
    expect(hasRecording({ ...SESSION, segments: [] })).toBe(false)
    expect(hasRecording(undefined)).toBe(false)
  })
})
