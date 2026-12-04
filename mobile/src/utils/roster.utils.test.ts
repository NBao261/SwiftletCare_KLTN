import { describe, expect, it } from '@jest/globals'
import type { House, RosterShift } from '@/types'
import { findCurrentAndNextShift, formatShiftDay, formatShiftLine, hasAnyShift, isOvernightShift } from '@/utils/roster.utils'

// Mốc giờ Việt Nam: 03/12/2026 là thứ Năm, 05/12 thứ Bảy, 06/12 Chủ nhật
const at = (localTime: string) => Date.parse(`${localTime}+07:00`)

function buildShift(overrides: Partial<RosterShift>): RosterShift {
  return { technician_id: 'tech-1', role: 'PRIMARY', weekdays: [1, 2, 3, 4, 5], start: '07:00', end: '17:00', ...overrides }
}

function buildHouse(id: string, roster?: RosterShift[]): House {
  return { _id: id, farm_id: 'farm-1', name: `Nhà ${id}`, floors: 3, roster }
}

describe('formatShiftLine', () => {
  it('liệt kê ngày từ thứ Hai, Chủ nhật cuối, kèm giờ và vai', () => {
    expect(formatShiftLine(buildShift({ weekdays: [0, 3, 1] }))).toBe('T2, T4, CN · 07:00–17:00 · Trực chính')
  })

  it('ca qua nửa đêm ghi "qua đêm", ca phụ ghi "Trực phụ"', () => {
    const shift = buildShift({ weekdays: [6], start: '22:00', end: '06:00', role: 'BACKUP' })
    expect(isOvernightShift(shift)).toBe(true)
    expect(formatShiftLine(shift)).toBe('T7 · 22:00–06:00 (qua đêm) · Trực phụ')
  })
})

describe('findCurrentAndNextShift', () => {
  it('đang trong ca: trả ca hiện tại với giờ bắt đầu, kết thúc đúng', () => {
    const house = buildHouse('A', [buildShift({})])
    const { current } = findCurrentAndNextShift([house], at('2026-12-03T09:30:00'))
    expect(current?.house._id).toBe('A')
    expect(current?.startsAt).toBe(at('2026-12-03T07:00:00'))
    expect(current?.endsAt).toBe(at('2026-12-03T17:00:00'))
  })

  it('ngoài ca: ca kế tiếp là ca gần nhất của mọi nhà, kể cả sang tuần sau', () => {
    const houses = [
      buildHouse('A', [buildShift({ weekdays: [1] })]),
      buildHouse('B', [buildShift({ weekdays: [5], start: '13:00' })]),
    ]
    const result = findCurrentAndNextShift(houses, at('2026-12-03T18:00:00'))
    expect(result.current).toBeNull()
    expect(result.next?.house._id).toBe('B')
    expect(result.next?.startsAt).toBe(at('2026-12-04T13:00:00'))
    // Sau ca thứ Sáu thì ca kế tiếp là thứ Hai tuần sau
    expect(findCurrentAndNextShift(houses, at('2026-12-04T20:00:00')).next?.startsAt).toBe(at('2026-12-07T07:00:00'))
  })

  it('ca qua đêm thứ Bảy tràn sang Chủ nhật vẫn là ca đang diễn ra, bắt đầu từ tối thứ Bảy', () => {
    const house = buildHouse('A', [buildShift({ weekdays: [6], start: '22:00', end: '06:00' })])
    const { current, next } = findCurrentAndNextShift([house], at('2026-12-06T01:00:00'))
    expect(current?.startsAt).toBe(at('2026-12-05T22:00:00'))
    expect(current?.endsAt).toBe(at('2026-12-06T06:00:00'))
    // Phần đuôi sau nửa đêm không tính là một lần ca bắt đầu
    expect(next?.startsAt).toBe(at('2026-12-12T22:00:00'))
  })

  it('chưa có ca nào thì không có ca hiện tại hay kế tiếp', () => {
    const houses = [buildHouse('A'), buildHouse('B', [])]
    expect(findCurrentAndNextShift(houses, at('2026-12-03T09:00:00'))).toEqual({ current: null, next: null })
    expect(hasAnyShift(houses)).toBe(false)
    expect(hasAnyShift([buildHouse('C', [buildShift({})])])).toBe(true)
  })
})

describe('formatShiftDay', () => {
  it('hôm nay, ngày mai theo giờ Việt Nam, xa hơn thì tên ngày', () => {
    const now = at('2026-12-03T23:30:00')
    expect(formatShiftDay(at('2026-12-03T23:45:00'), now)).toBe('hôm nay')
    expect(formatShiftDay(at('2026-12-04T07:00:00'), now)).toBe('ngày mai')
    expect(formatShiftDay(at('2026-12-06T07:00:00'), now)).toBe('CN')
  })
})
