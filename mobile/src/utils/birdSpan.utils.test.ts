import { describe, expect, it } from '@jest/globals'
import { getBirdSpan, getBirdSpanDays, getBirdSpanSelection } from '@/utils/birdSpan.utils'

describe('getBirdSpan, getBirdSpanDays, getBirdSpanSelection', () => {
  it('gộp tuần, tháng là 12 tuần, 12 tháng; gộp ngày theo khoảng, khoảng ngắn hơn 7 ngày thì 7 ngày', () => {
    expect(getBirdSpan('30d', 'day')).toBe('30d')
    expect(getBirdSpan('24h', 'day')).toBe('7d')
    expect(getBirdSpan('7d', 'week')).toBe('12w')
    expect(getBirdSpan('30d', 'month')).toBe('12m')
  })

  it('số ngày tải và cách gộp của từng lựa chọn', () => {
    expect(['7d', '30d', '12w', '12m'].map(span => getBirdSpanDays(span as '7d'))).toEqual([7, 30, 84, 365])
    expect(getBirdSpanSelection('30d')).toEqual({ period: 'day', range: '30d' })
    expect(getBirdSpanSelection('12w')).toEqual({ period: 'week', range: null })
    expect(getBirdSpanSelection('12m')).toEqual({ period: 'month', range: null })
  })
})
