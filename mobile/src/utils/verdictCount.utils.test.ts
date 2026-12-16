import { describe, expect, it } from '@jest/globals'
import { pickVerdictFarmId, splitVerdictCounts } from '@/utils/verdictCount.utils'

describe('splitVerdictCounts', () => {
  it('farm chưa có chuyên gia tính cho chủ trại, farm có chuyên gia tính cho chuyên gia', () => {
    expect(
      splitVerdictCounts([
        { hasExpert: false, count: 2 },
        { hasExpert: true, count: 3 },
        { hasExpert: false, count: 1 },
      ]),
    ).toEqual({ mine: 3, expert: 3, total: 6 })
  })

  it('không có farm nào thì đều 0', () => {
    expect(splitVerdictCounts([])).toEqual({ mine: 0, expert: 0, total: 0 })
  })
})

describe('pickVerdictFarmId', () => {
  it('ưu tiên farm chủ trại tự kết luận, dù đứng sau farm có chuyên gia', () => {
    expect(
      pickVerdictFarmId([
        { farmId: 'empty', hasExpert: false, count: 0 },
        { farmId: 'expert', hasExpert: true, count: 2 },
        { farmId: 'mine', hasExpert: false, count: 1 },
      ]),
    ).toBe('mine')
  })

  it('chỉ còn cảnh báo chờ chuyên gia thì mở farm đó', () => {
    expect(
      pickVerdictFarmId([
        { farmId: 'empty', hasExpert: false, count: 0 },
        { farmId: 'expert', hasExpert: true, count: 2 },
      ]),
    ).toBe('expert')
  })

  it('không farm nào chờ thì để màn tự chọn', () => {
    expect(pickVerdictFarmId([{ farmId: 'empty', hasExpert: true, count: 0 }])).toBeUndefined()
  })
})
