import { describe, expect, it } from 'vitest'
import { switchingPredictions } from '@/lib/switchingPrediction'

describe('switchingPredictions', () => {
  it('giữ thứ tự phun sương, quạt, chu kỳ ngắn; bỏ chỉ số thiếu một trong hai số', () => {
    expect(switchingPredictions({ short_cycles_now: 12, short_cycles_suggested: 3, switches_misting_now: 300, switches_misting_suggested: 220, switches_ventilation_now: 40 }))
      .toEqual([{ metric: 'switchesMisting', now: 300, suggested: 220 }, { metric: 'shortCycles', now: 12, suggested: 3 }])
    expect(switchingPredictions(null)).toEqual([])
  })
})
