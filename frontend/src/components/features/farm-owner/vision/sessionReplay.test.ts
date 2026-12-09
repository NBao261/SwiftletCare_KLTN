import { describe, expect, it } from 'vitest'
import type { RecordedSession } from '@/apis/shared/stream.api'
import { positionPct, replayDates, segmentFrom, timeAtPct, timelineParts } from './sessionReplay'

// Phiên sáng 05:30–07:00 giờ VN; có hình 05:30–06:00 và 06:30–06:45, đoạn đầu bắt đầu trước khung
const segment = (start: string, end: string) => ({ start, end, url: `https://r2.test/${start}.mp4?sig` })
const session: RecordedSession = {
  session: 'MORNING_EXIT',
  start: '2026-12-06T22:30:00.000Z',
  end: '2026-12-07T00:00:00.000Z',
  spans: [
    { start: '2026-12-06T23:30:00.000Z', end: '2026-12-06T23:45:00.000Z' },
    { start: '2026-12-06T22:30:00.000Z', end: '2026-12-06T23:00:00.000Z' },
  ],
  segments: [
    segment('2026-12-06T23:30:00.000Z', '2026-12-06T23:45:00.000Z'),
    segment('2026-12-06T22:25:00.000Z', '2026-12-06T22:35:00.000Z'),
    segment('2026-12-06T22:35:00.000Z', '2026-12-06T22:45:00.000Z'),
    segment('2026-12-06T22:45:00.000Z', '2026-12-06T23:00:00.000Z'),
  ],
}
const at = (iso: string) => Date.parse(iso)

describe('sessionReplay', () => {
  it('15 ngày gần nhất theo giờ Việt Nam, hôm nay trước', () => {
    // 18:00 UTC ngày 6 đã là ngày 7 ở Việt Nam
    const dates = replayDates(at('2026-12-06T18:00:00Z'))
    expect(dates).toHaveLength(15)
    expect(dates.slice(0, 3)).toEqual(['2026-12-07', '2026-12-06', '2026-12-05'])
    expect(dates.at(-1)).toBe('2026-11-23')
  })

  it('thanh thời gian xen đoạn có hình với chỗ trống', () => {
    expect(timelineParts(session).map(part => [Math.round(part.leftPct), Math.round(part.widthPct), part.recorded])).toEqual([
      [0, 33, true], [33, 33, false], [67, 17, true], [83, 17, false],
    ])
    expect(timelineParts({ ...session, spans: [] })).toEqual([{ leftPct: 0, widthPct: 100, recorded: false }])
  })

  it('phát đoạn chứa mốc từ đúng giây, rơi vào chỗ trống thì đầu đoạn kế, hết hình thì không phát', () => {
    // Đầu khung 05:30 nằm trong đoạn 05:25–05:35: tua 5 phút
    expect(segmentFrom(session, at('2026-12-06T22:30:00Z'))).toMatchObject({
      segment: { url: 'https://r2.test/2026-12-06T22:25:00.000Z.mp4?sig' }, offsetSec: 300,
    })
    const gap = segmentFrom(session, at('2026-12-06T23:10:00Z'))
    expect([gap?.start, gap?.offsetSec]).toEqual([at('2026-12-06T23:30:00Z'), 0])
    // Hết một đoạn thì gọi lại với giờ kết thúc: sang đoạn liền sau từ đầu
    expect(segmentFrom(session, at('2026-12-06T22:35:00Z'))).toMatchObject({ start: at('2026-12-06T22:35:00Z'), offsetSec: 0 })
    expect(segmentFrom(session, at('2026-12-06T23:45:00Z'))).toBeNull()
  })

  it('đổi qua lại giữa mốc và vị trí trên thanh', () => {
    expect(positionPct(session, at('2026-12-06T23:15:00Z'))).toBe(50)
    expect(positionPct(session, at('2026-12-07T01:00:00Z'))).toBe(100)
    expect(timeAtPct(session, 50)).toBe(at('2026-12-06T23:15:00Z'))
  })
})
