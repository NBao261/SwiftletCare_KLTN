import { describe, expect, it } from 'vitest'
import { buildRelayChart, onDuration, rangeBounds, yesterdayInVietnam } from '@/components/features/farm-owner/farms/relayLogChart'
import type { RelayLogHourly } from '@/apis/farm-owner/analytics.api'

const base: RelayLogHourly = {
  from: '2026-12-06T00:30:00.000Z',
  to: '2026-12-06T04:30:00.000Z',
  budget_per_day: { misting: 274, ventilation: 274 },
  hours: [],
  offline: [],
}

describe('buildRelayChart', () => {
  it('đủ mọi giờ của khoảng, giờ không có dòng là 0; loa không vào biểu đồ', () => {
    const chart = buildRelayChart({
      ...base,
      hours: [
        { hour: '2026-12-06T01:00:00.000Z', relay: 'misting', auto: 3, manual: 1, forced: 0 },
        { hour: '2026-12-06T03:00:00.000Z', relay: 'misting', auto: 2, manual: 0, forced: 1 },
        { hour: '2026-12-06T03:00:00.000Z', relay: 'speaker', auto: 9, manual: 0, forced: 0 },
      ],
    })
    expect(chart.slots).toHaveLength(5)
    expect(chart.slots[0]).toBe('2026-12-06T00:00:00.000Z')
    expect(chart.series.misting.auto).toEqual([0, 3, 0, 2, 0])
    expect(chart.series.misting.forced).toEqual([0, 0, 0, 1, 0])
    expect(chart.series.misting.autoTotal).toBe(5)
    expect(chart.series.ventilation.autoTotal).toBe(0)
  })

  it('khoảng mất kết nối tô đúng các giờ; to trống là còn mất tới hết khoảng', () => {
    const chart = buildRelayChart({
      ...base,
      offline: [
        { device_id: 'node_1', from: '2026-12-06T01:10:00.000Z', to: '2026-12-06T02:20:00.000Z' },
        { device_id: 'node_2', from: '2026-12-06T03:40:00.000Z', to: null },
      ],
    })
    expect(chart.offline).toEqual([[], ['node_1'], ['node_1'], ['node_2'], ['node_2']])
  })

  it('khoảng 24 giờ lệch giờ tròn vẫn là đúng 1 ngày khi tính hạn mức', () => {
    expect(buildRelayChart({ ...base, from: '2026-12-05T04:30:00.000Z', to: '2026-12-06T04:30:00.000Z' }).days).toBe(1)
  })

  it('khoảng gửi backend lùi đúng số ngày', () => {
    const now = Date.parse('2026-12-07T00:00:00.000Z')
    expect(rangeBounds('3d', now)).toEqual({ from: '2026-12-04T00:00:00.000Z', to: '2026-12-07T00:00:00.000Z' })
  })
})

describe('ngày rà soát và thời gian bật', () => {
  it('hôm qua theo giờ Việt Nam, kể cả lúc 23 giờ UTC đã sang ngày mới ở Việt Nam', () => {
    expect(yesterdayInVietnam(Date.parse('2026-12-07T23:30:00Z'))).toBe('2026-12-07')
    expect(yesterdayInVietnam(Date.parse('2026-12-07T10:00:00Z'))).toBe('2026-12-06')
  })

  it('giây bật thành giờ và phút', () => {
    expect(onDuration(5 * 3600 + 12 * 60 + 20)).toEqual({ hours: 5, minutes: 12 })
    expect(onDuration(0)).toEqual({ hours: 0, minutes: 0 })
  })
})
