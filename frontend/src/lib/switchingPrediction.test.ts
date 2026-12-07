import { describe, expect, it } from 'vitest'
import { switchingPredictions } from '@/lib/switchingPrediction'

describe('switchingPredictions', () => {
  it('giữ thứ tự phun sương, quạt, chu kỳ ngắn; bỏ chỉ số thiếu một trong hai số', () => {
    expect(switchingPredictions({ shortCyclesNow: 12, shortCyclesSuggested: 3, switchesMistingNow: 300, switchesMistingSuggested: 220, switchesVentilationNow: 40 }))
      .toEqual([{ metric: 'switchesMisting', now: 300, suggested: 220 }, { metric: 'shortCycles', now: 12, suggested: 3 }])
    expect(switchingPredictions(null)).toEqual([])
  })
})
