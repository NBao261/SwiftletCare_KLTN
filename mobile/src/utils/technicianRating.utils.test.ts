import { describe, expect, it } from '@jest/globals'
import { countPendingDaysByHouse, pickNextPendingDay } from '@/utils/technicianRating.utils'

const day = (id: string, houseId: string, date: string) => ({ _id: id, house_id: houseId, date })

describe('pickNextPendingDay', () => {
  const days = [
    day('a-3', 'house-a', '2026-12-03'),
    day('b-1', 'house-b', '2026-11-28'),
    day('a-1', 'house-a', '2026-12-01'),
    day('a-2', 'house-a', '2026-12-02'),
  ]

  it('ưu tiên ngày cũ nhất của cùng nhà, bỏ ngày vừa chấm', () => {
    expect(pickNextPendingDay(days, 'a-1', 'house-a')?._id).toBe('a-2')
  })

  it('nhà hết ngày chờ thì sang ngày cũ nhất của nhà khác', () => {
    expect(pickNextPendingDay([day('a-1', 'house-a', '2026-12-01'), ...days.slice(0, 2)], 'a-3', 'house-c')?._id).toBe('b-1')
    expect(
      pickNextPendingDay([day('a-1', 'house-a', '2026-12-01'), day('b-1', 'house-b', '2026-11-28')], 'a-1', 'house-a')?._id,
    ).toBe('b-1')
  })

  it('không còn ngày nào thì null', () => {
    expect(pickNextPendingDay([day('a-1', 'house-a', '2026-12-01')], 'a-1', 'house-a')).toBeNull()
    expect(pickNextPendingDay([], 'a-1', null)).toBeNull()
  })
})

describe('countPendingDaysByHouse', () => {
  it('đếm số ngày chờ của từng nhà', () => {
    const counts = countPendingDaysByHouse([{ house_id: 'house-a' }, { house_id: 'house-b' }, { house_id: 'house-a' }])
    expect(counts.get('house-a')).toBe(2)
    expect(counts.get('house-b')).toBe(1)
    expect(counts.get('house-c')).toBeUndefined()
  })
})
