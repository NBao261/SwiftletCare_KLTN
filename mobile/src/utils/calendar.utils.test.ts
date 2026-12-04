import { describe, expect, it } from '@jest/globals'
import { getDaysInMonth, getMonthGrid, isDateInRange, isMonthSelectable, shiftMonth } from '@/utils/calendar.utils'

describe('calendar.utils', () => {
  it('lưới tháng bắt đầu thứ Hai, ô ngoài tháng là null', () => {
    // 01/12/2026 là thứ Ba
    const grid = getMonthGrid({ year: 2026, month: 12 })
    expect(grid[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(grid.flat().filter(Boolean)).toHaveLength(31)
    expect(grid.every(week => week.length === 7)).toBe(true)
  })

  it('số ngày của tháng, kể cả tháng 2 năm nhuận', () => {
    expect(getDaysInMonth({ year: 2028, month: 2 })).toBe(29)
    expect(getDaysInMonth({ year: 2026, month: 2 })).toBe(28)
  })

  it('lùi, tới tháng qua năm', () => {
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
  })

  it('khoảng chọn được của ngày và tháng', () => {
    expect(isDateInRange('2026-12-02', undefined, '2026-12-01')).toBe(false)
    expect(isDateInRange('2026-12-01', '2026-01-01', '2026-12-01')).toBe(true)
    expect(isMonthSelectable({ year: 2027, month: 1 }, undefined, '2026-12-02')).toBe(false)
    expect(isMonthSelectable({ year: 2026, month: 12 }, undefined, '2026-12-02')).toBe(true)
  })
})
