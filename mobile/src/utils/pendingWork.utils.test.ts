import { describe, expect, it } from '@jest/globals'
import type { ExpertQueueGroup, ExpertQueueItem } from '@/types'
import {
  collectPendingRefIds,
  countHousesNeedingAction,
  countByHouseAndKind,
  formatBadgeCount,
  getKindsOfGroups,
  getQueueGroupOf,
  parseQueueGroupFilter,
  QUEUE_GROUP_FILTERS,
  PENDING_KIND_ORDER,
  QUEUE_GROUPS,
  isInScope,
  queueGroupsToItems,
  sortByPendingCount,
  summarizePending,
  type PendingItem,
} from '@/utils/pendingWork.utils'

const items: PendingItem[] = [
  { kind: 'alert_verdict', refId: 'alert-1', farmId: 'farm-1', houseId: 'house-a' },
  { kind: 'alert_verdict', refId: 'alert-2', farmId: 'farm-1', houseId: 'house-b' },
  { kind: 'parameter_review', refId: 'review-1', farmId: 'farm-1', houseId: 'house-a' },
  { kind: 'profile_draft', refId: 'profile-1', farmId: 'farm-1', houseId: null },
  { kind: 'report_conclusion', refId: 'report-1', farmId: 'farm-2', houseId: 'house-c' },
]

function queueItem(id: string, houseName: string | null): ExpertQueueItem {
  return { id, title: 'Việc', house_name: houseName, at: '2026-12-01T01:00:00.000Z', reminded: false }
}

describe('isInScope', () => {
  it('lọc theo farm, nhà, và việc cấp farm', () => {
    expect(isInScope(items[0], {})).toBe(true)
    expect(isInScope(items[4], { farmId: 'farm-1' })).toBe(false)
    expect(isInScope(items[0], { farmId: 'farm-1', houseId: 'house-a' })).toBe(true)
    expect(isInScope(items[1], { houseId: 'house-a' })).toBe(false)
    expect(isInScope(items[3], { isFarmLevel: true })).toBe(true)
    expect(isInScope(items[0], { isFarmLevel: true })).toBe(false)
  })
})

describe('summarizePending', () => {
  it('đếm theo loại, theo nhà và việc cấp farm của mọi farm', () => {
    const summary = summarizePending(items, new Map())
    expect(summary.total).toBe(5)
    expect(summary.totalsByKind.get('alert_verdict')).toBe(2)
    expect(summary.countsByHouse.get('house-a')).toBe(2)
    expect(summary.countsByHouse.size).toBe(3)
    expect(summary.farmLevelCount).toBe(1)
  })

  it('xem cả farm: số của loại là số lớn hơn giữa số đã tải và group.total (danh sách bị cắt)', () => {
    const groups = new Map<string, ExpertQueueGroup[]>([
      ['farm-1', [{ kind: 'alert_verdict', total: 7, items: [] }]],
      ['farm-2', [{ kind: 'alert_verdict', total: 1, items: [] }]],
    ])
    expect(summarizePending(items, groups, { farmId: 'farm-1' }).totalsByKind.get('alert_verdict')).toBe(7)
    // Mọi farm: cộng group.total của từng farm
    expect(summarizePending(items, groups).totalsByKind.get('alert_verdict')).toBe(8)
  })

  it('xem một nhà: chỉ đếm việc đã tải của nhà đó, không lấy group.total', () => {
    const groups = new Map<string, ExpertQueueGroup[]>([['farm-1', [{ kind: 'alert_verdict', total: 7, items: [] }]]])
    const summary = summarizePending(items, groups, { farmId: 'farm-1', houseId: 'house-a' })
    expect(summary.totalsByKind.get('alert_verdict')).toBe(1)
    expect(summary.total).toBe(2)
  })
})

describe('queueGroupsToItems', () => {
  it('đề xuất luật thời tiết lấy id việc làm nhà, mùa vụ tra nhà theo tên, hồ sơ thuộc cả farm', () => {
    const groups: ExpertQueueGroup[] = [
      { kind: 'weather_proposal', total: 1, items: [queueItem('house-a', 'Nhà A')] },
      { kind: 'season_conclusion', total: 1, items: [queueItem('cycle-1', 'Nhà B')] },
      { kind: 'profile_draft', total: 1, items: [queueItem('profile-1', null)] },
      { kind: 'alert_verdict', total: 1, items: [queueItem('alert-9', 'Nhà A')] },
    ]
    const result = queueGroupsToItems(
      'farm-1',
      groups,
      ['weather_proposal', 'season_conclusion', 'profile_draft'],
      new Map([
        ['Nhà A', 'house-a'],
        ['Nhà B', 'house-b'],
      ]),
    )
    expect(result).toEqual([
      { kind: 'weather_proposal', refId: 'house-a', farmId: 'farm-1', houseId: 'house-a' },
      { kind: 'season_conclusion', refId: 'cycle-1', farmId: 'farm-1', houseId: 'house-b' },
      { kind: 'profile_draft', refId: 'profile-1', farmId: 'farm-1', houseId: null },
    ])
  })
})

describe('countByHouseAndKind, sortByPendingCount', () => {
  it('đếm theo nhà rồi theo loại trong một farm, bỏ việc cấp farm', () => {
    const counts = countByHouseAndKind(items, { farmId: 'farm-1' })
    expect(counts.get('house-a')?.get('alert_verdict')).toBe(1)
    expect(counts.get('house-a')?.get('parameter_review')).toBe(1)
    expect(counts.has('house-c')).toBe(false)
  })

  it('nhà còn việc trước, nhiều việc trước, cùng số giữ thứ tự cũ', () => {
    const houses = [{ id: 'house-d' }, { id: 'house-b' }, { id: 'house-a' }, { id: 'house-e' }]
    const counts = new Map([
      ['house-a', 2],
      ['house-b', 1],
    ])
    expect(sortByPendingCount(houses, house => house.id, counts).map(house => house.id)).toEqual([
      'house-a',
      'house-b',
      'house-d',
      'house-e',
    ])
  })
})

describe('collectPendingRefIds, formatBadgeCount', () => {
  it('gom id của mọi việc còn chờ', () => {
    expect(collectPendingRefIds(items).has('review-1')).toBe(true)
    expect(collectPendingRefIds(items).has('review-2')).toBe(false)
  })

  it('0 thì không có huy hiệu, quá 99 thì 99+', () => {
    expect(formatBadgeCount(0)).toBeNull()
    expect(formatBadgeCount(7)).toBe('7')
    expect(formatBadgeCount(100)).toBe('99+')
  })
})

describe('QUEUE_GROUPS, getQueueGroupOf', () => {
  it('mọi loại việc trừ cảnh báo chờ kết luận thuộc đúng một nhóm', () => {
    for (const kind of PENDING_KIND_ORDER) {
      const groups = QUEUE_GROUPS.filter(group => group.kinds.includes(kind))
      expect(groups.length).toBe(kind === 'alert_verdict' ? 0 : 1)
    }
  })

  it('tra nhóm theo loại việc', () => {
    expect(getQueueGroupOf('profile_draft')?.id).toBe('config_review')
    expect(getQueueGroupOf('weather_proposal')?.id).toBe('algorithm_tuning')
    expect(getQueueGroupOf('season_conclusion')?.id).toBe('periodic_closing')
    expect(getQueueGroupOf('alert_verdict')).toBeUndefined()
  })
})

describe('countHousesNeedingAction', () => {
  it('đếm nhà còn cảnh báo hoặc việc chờ, mỗi nhà một lần', () => {
    const openAlerts = new Map([
      ['house-a', 2],
      ['house-c', 0],
    ])
    const pending = new Map([
      ['house-a', 3],
      ['house-b', 1],
    ])
    const count = countHousesNeedingAction(
      ['house-a', 'house-b', 'house-c', 'house-d'],
      houseId => openAlerts.get(houseId) ?? 0,
      pending,
    )
    expect(count).toBe(2)
  })
})

describe('lọc màn Việc chờ theo ô số của Trang chủ', () => {
  it('"Cần duyệt" gồm duyệt cấu hình và tinh chỉnh thuật toán, "Cần chốt" là chốt số liệu định kỳ', () => {
    expect(getKindsOfGroups(QUEUE_GROUP_FILTERS.approve)).toEqual([
      'parameter_review',
      'profile_draft',
      'recommendation_rule',
      'coefficient_proposal',
      'weather_proposal',
    ])
    expect(getKindsOfGroups(QUEUE_GROUP_FILTERS.closing)).toEqual(['report_conclusion', 'disagreeing_day', 'season_conclusion'])
  })

  it('tham số lạ thì không lọc', () => {
    expect(parseQueueGroupFilter('approve')).toBe('approve')
    expect(parseQueueGroupFilter('closing')).toBe('closing')
    expect(parseQueueGroupFilter('alerts')).toBeNull()
    expect(parseQueueGroupFilter(undefined)).toBeNull()
  })
})
