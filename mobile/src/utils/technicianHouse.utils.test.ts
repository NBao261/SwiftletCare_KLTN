import { describe, expect, it } from '@jest/globals'
import type { House } from '@/types'
import {
  buildTechnicianHouseRows,
  countDevicesByHouse,
  countHousesByHealth,
  getTechnicianHouseHealth,
  parseTechnicianHouseTab,
  pickTechnicianHouseTab,
  selectTechnicianHouses,
} from '@/utils/technicianHouse.utils'

function buildHouse(id: string, name: string, farmId = 'farm-1'): House {
  return { _id: id, farm_id: farmId, name, floors: 2 }
}

describe('countDevicesByHouse', () => {
  it('controller tra nhà qua tầng, camera theo nhà; PENDING chỉ tính vào tổng', () => {
    const counts = countDevicesByHouse(
      [
        { _id: 'zone-a1', house_id: 'A' },
        { _id: 'zone-b1', house_id: 'B' },
      ],
      [
        { zone_id: 'zone-a1', status: 'ONLINE' },
        { zone_id: 'zone-a1', status: 'OFFLINE' },
        { zone_id: 'zone-b1', status: 'PENDING' },
        { zone_id: 'zone-khac', status: 'ONLINE' },
      ],
      [{ house_id: 'A', status: 'ONLINE' }],
    )
    expect(counts.get('A')).toEqual({ total: 3, online: 2, offline: 1 })
    expect(counts.get('B')).toEqual({ total: 1, online: 0, offline: 0 })
    expect(counts.has('C')).toBe(false)
  })
})

describe('getTechnicianHouseHealth', () => {
  it('cảnh báo đang mở hoặc thiết bị mất kết nối là cần xử lý; không thiết bị là chưa có thiết bị', () => {
    expect(getTechnicianHouseHealth(2, { total: 3, online: 3, offline: 0 })).toBe('attention')
    expect(getTechnicianHouseHealth(0, { total: 3, online: 2, offline: 1 })).toBe('attention')
    expect(getTechnicianHouseHealth(0, { total: 3, online: 3, offline: 0 })).toBe('normal')
    expect(getTechnicianHouseHealth(null, { total: 0, online: 0, offline: 0 })).toBe('empty')
  })
})

describe('buildTechnicianHouseRows + selectTechnicianHouses', () => {
  const houses = [
    buildHouse('A', 'Nhà A'),
    buildHouse('B', 'Nhà Bến Tre', 'farm-2'),
    buildHouse('C', 'Nhà C'),
    buildHouse('D', 'Nhà Đông'),
  ]
  const rows = buildTechnicianHouseRows(
    houses,
    new Map([
      ['farm-1', 'Trại Long An'],
      ['farm-2', 'Trại Bến Tre'],
    ]),
    new Map([
      ['A', 1],
      ['B', 0],
      ['C', 3],
    ]),
    new Map([
      ['A', { total: 2, online: 2, offline: 0 }],
      ['B', { total: 2, online: 2, offline: 0 }],
      ['C', { total: 1, online: 1, offline: 0 }],
    ]),
  )

  it('ghi tên farm khi được giao nhà ở từ 2 farm, đếm nhà theo nhóm', () => {
    expect(rows[0].farmName).toBe('Trại Long An')
    expect(rows.map(row => row.health)).toEqual(['attention', 'normal', 'attention', 'empty'])
    expect(countHousesByHealth(rows)).toEqual({ all: 4, attention: 2, normal: 1, empty: 1 })
  })

  it('xếp nhà cần xử lý lên đầu, nhiều cảnh báo trước, rồi bình thường, cuối là chưa có thiết bị', () => {
    expect(selectTechnicianHouses(rows, 'all', '').map(row => row.house._id)).toEqual(['C', 'A', 'B', 'D'])
    expect(selectTechnicianHouses(rows, 'attention', '').map(row => row.house._id)).toEqual(['C', 'A'])
  })

  it('tìm không dấu theo tên nhà và tên farm', () => {
    expect(selectTechnicianHouses(rows, 'all', 'dong').map(row => row.house._id)).toEqual(['D'])
    expect(selectTechnicianHouses(rows, 'all', 'long an').map(row => row.house._id)).toEqual(['C', 'A', 'D'])
    expect(selectTechnicianHouses(rows, 'normal', 'nha c')).toEqual([])
  })
})

describe('parseTechnicianHouseTab + pickTechnicianHouseTab', () => {
  it('nhận đúng 3 tab; không có hoặc giá trị lạ (tab cũ field, birds) thì để màn tự chọn', () => {
    expect(parseTechnicianHouseTab('history')).toBe('history')
    expect(parseTechnicianHouseTab('work')).toBe('work')
    expect(parseTechnicianHouseTab('devices')).toBe('devices')
    expect(parseTechnicianHouseTab(undefined)).toBeNull()
    expect(parseTechnicianHouseTab('field')).toBeNull()
    expect(parseTechnicianHouseTab('birds')).toBeNull()
  })

  it('còn việc chờ thì mở Việc, hết việc thì mở thẳng Thiết bị', () => {
    expect(pickTechnicianHouseTab(2)).toBe('work')
    expect(pickTechnicianHouseTab(0)).toBe('devices')
  })
})
