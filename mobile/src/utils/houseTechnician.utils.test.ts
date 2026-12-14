import { describe, expect, it } from '@jest/globals'
import type { FarmMember } from '@/types'
import { getHouseTechnicianRows } from '@/utils/houseTechnician.utils'

function buildMember(userId: string, overrides: Partial<FarmMember> = {}): FarmMember {
  return { user_id: userId, is_primary: false, role: 'FARM_TECHNICIAN', joined_at: '2026-12-01T00:00:00Z', ...overrides }
}

describe('getHouseTechnicianRows', () => {
  it('chỉ lấy kỹ thuật viên, thợ chính trước, rồi người đã giao, rồi người chưa giao', () => {
    const members = [
      buildMember('owner', { role: 'FARM_OWNER', full_name: 'Chủ' }),
      buildMember('b', { full_name: 'Bình' }),
      buildMember('a', { full_name: 'An' }),
      buildMember('c', { full_name: 'Chi' }),
      buildMember('expert', { role: 'DOMAIN_EXPERT', full_name: 'Chuyên gia' }),
    ]
    const rows = getHouseTechnicianRows(members, {
      technicians: [
        { user_id: 'c', primary: false },
        { user_id: 'b', primary: true },
      ],
    })
    expect(rows.map(row => [row.userId, row.isAssigned, row.isPrimary])).toEqual([
      ['b', true, true],
      ['c', true, false],
      ['a', false, false],
    ])
  })

  it('thiếu tên thì dùng email, nhà chưa giao ai thì mọi người chưa giao', () => {
    const rows = getHouseTechnicianRows([buildMember('x', { email: 'tho@swiftletcare.dev' })], {})
    expect(rows).toEqual([{ userId: 'x', name: 'tho@swiftletcare.dev', isAssigned: false, isPrimary: false }])
  })
})
