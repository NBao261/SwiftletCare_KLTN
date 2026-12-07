import { describe, expect, it } from 'vitest'
import type { RecordedSession } from '@/apis/shared/stream.api'
import { playableFrom, playbackUrl, positionPct, replayDates, timeAtPct, timelineParts } from './sessionReplay'

// Phiên sáng 05:30–07:00 giờ VN; có hình 05:30–06:00 và 06:30–06:45
const session: RecordedSession = {
  session: 'MORNING_EXIT',
  start: '2026-12-06T22:30:00.000Z',
  end: '2026-12-07T00:00:00.000Z',
  spans: [
    { start: '2026-12-06T23:30:00.000Z', end: '2026-12-06T23:45:00.000Z' },
    { start: '2026-12-06T22:30:00.000Z', end: '2026-12-06T23:00:00.000Z' },
  ],
}
const at = (iso: string) => Date.parse(iso)

describe('sessionReplay', () => {
  it('7 ngày gần nhất theo giờ Việt Nam, hôm nay trước', () => {
    // 18:00 UTC ngày 6 đã là ngày 7 ở Việt Nam
    expect(replayDates(at('2026-12-06T18:00:00Z'))).toEqual([
      '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-12-01',
    ])
  })

  it('thanh thời gian xen đoạn có hình với chỗ trống', () => {
    expect(timelineParts(session).map(part => [Math.round(part.leftPct), Math.round(part.widthPct), part.recorded])).toEqual([
      [0, 33, true], [33, 33, false], [67, 17, true], [83, 17, false],
    ])
    expect(timelineParts({ ...session, spans: [] })).toEqual([{ leftPct: 0, widthPct: 100, recorded: false }])
  })

  it('phát từ mốc trong đoạn có hình, rơi vào chỗ trống thì sang đoạn kế, hết hình thì không phát', () => {
    expect(playableFrom(session, at('2026-12-06T22:40:00Z'))).toEqual({ start: at('2026-12-06T22:40:00Z'), end: at('2026-12-06T23:00:00Z') })
    expect(playableFrom(session, at('2026-12-06T23:10:00Z'))).toEqual({ start: at('2026-12-06T23:30:00Z'), end: at('2026-12-06T23:45:00Z') })
    // Hết đoạn đầu thì đi tiếp sang đoạn kế
    expect(playableFrom(session, at('2026-12-06T23:00:00Z'))?.start).toBe(at('2026-12-06T23:30:00Z'))
    expect(playableFrom(session, at('2026-12-06T23:50:00Z'))).toBeNull()
  })

  it('đổi qua lại giữa mốc và vị trí trên thanh', () => {
    expect(positionPct(session, at('2026-12-06T23:15:00Z'))).toBe(50)
    expect(positionPct(session, at('2026-12-07T01:00:00Z'))).toBe(100)
    expect(timeAtPct(session, 50)).toBe(at('2026-12-06T23:15:00Z'))
  })

  it('URL /get kèm mốc bắt đầu, số giây, định dạng và token', () => {
    const url = new URL(playbackUrl('/playback/', 'cam-a', 'tok', { start: at('2026-12-06T22:40:00Z'), end: at('2026-12-06T23:00:00Z') }), 'https://x.vn')
    expect(url.pathname).toBe('/playback/get')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      path: 'cam-a', start: '2026-12-06T22:40:00.000Z', duration: '1200', format: 'fmp4', token: 'tok',
    })
  })
})
