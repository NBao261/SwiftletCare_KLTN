import { describe, expect, it } from '@jest/globals'
import type { ExpertQueueGroup, ExpertQueueItem } from '@/types'
import {
  countExpertQueue,
  disagreementToQueueItem,
  findQueueGroup,
  getDisagreementWindow,
  getQueueItemHref,
  getReviewEditHref,
  mergeQueueGroups,
  reportToQueueItem,
  summarizeExpertQueue,
} from '@/utils/expertQueue.utils'

const item: ExpertQueueItem = { id: 'item-1', title: 'Việc', house_name: 'Nhà A', at: '2026-11-27T01:00:00.000Z', reminded: false }

function group(kind: ExpertQueueGroup['kind'], total: number): ExpertQueueGroup {
  return { kind, total, items: total > 0 ? [item] : [] }
}

describe('expertQueue.utils', () => {
  it('đếm riêng việc làm trên mobile và việc chỉ có trên web', () => {
    const groups = [group('alert_verdict', 3), group('parameter_review', 2), group('profile_draft', 1), group('season_conclusion', 4)]
    expect(countExpertQueue(groups)).toEqual({ mobileTotal: 9, webOnlyTotal: 1 })
    expect(countExpertQueue([])).toEqual({ mobileTotal: 0, webOnlyTotal: 0 })
  })

  it('tóm tắt hai nhóm đầu còn việc, bỏ nhóm trống', () => {
    const groups = [group('alert_verdict', 0), group('parameter_review', 2), group('weather_proposal', 1), group('disagreeing_day', 5)]
    expect(summarizeExpertQueue(groups)).toBe('2 thay đổi chờ duyệt · 1 đề xuất luật thời tiết')
    expect(summarizeExpertQueue([])).toBe('')
  })

  it('"Chỉnh thêm" mở đúng mục Cài đặt nhà ở chế độ sửa, ‹ về màn đã mở; vòng đếm mở màn một nhà; thiếu nhà thì không có nút', () => {
    expect(getReviewEditHref({ group: 'thresholds', zone_id: 'zone-1' }, 'house-1', '/(tabs)/home')).toEqual({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: 'house-1', section: 'thresholds', zoneId: 'zone-1', edit: '1', returnTo: '/(tabs)/home' },
    })
    expect(getReviewEditHref({ group: 'return_rate_drop' }, 'house-1', '/pending-tasks')).toEqual({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: 'house-1', section: 'bird-count', zoneId: '', edit: '1', returnTo: '/pending-tasks' },
    })
    expect(getReviewEditHref({ group: 'counting_ring' }, 'house-1', '/(tabs)/home')).toEqual({
      pathname: '/(tabs)/farms/[houseId]',
      params: { houseId: 'house-1', returnTo: '/(tabs)/home' },
    })
    expect(getReviewEditHref({ group: 'fuzzy', zone_id: 'zone-1' }, undefined, '/(tabs)/home')).toBeNull()
  })

  it('mỗi loại việc mở đúng màn xử lý', () => {
    expect(getQueueItemHref('alert_verdict', item, undefined, '/(tabs)/home')).toEqual({ pathname: '/alert/[alertId]', params: { alertId: 'item-1' } })
    expect(getQueueItemHref('disagreeing_day', item, undefined, '/(tabs)/home')).toEqual({ pathname: '/health/[dayId]', params: { dayId: 'item-1' } })
    expect(getQueueItemHref('weather_proposal', item, undefined, '/(tabs)/home')).toEqual({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: 'item-1', section: 'weather', returnTo: '/(tabs)/home' },
    })
    expect(getQueueItemHref('report_conclusion', item, 'house-1', '/pending-tasks')).toEqual({
      pathname: '/(tabs)/analytics',
      params: { tab: 'reports', houseId: 'house-1', reportId: 'item-1', returnTo: '/pending-tasks' },
    })
    expect(getQueueItemHref('report_conclusion', item, undefined, '/pending-tasks')).toBeNull()
    expect(getQueueItemHref('season_conclusion', item, undefined, '/pending-tasks')).toEqual({
      pathname: '/harvests',
      params: { cycleId: 'item-1' },
    })
    expect(getQueueItemHref('profile_draft', item, 'house-1', '/pending-tasks')).toBeNull()
  })
})

describe('mergeQueueGroups', () => {
  const makeItem = (id: string) => ({ id, title: id, house_name: null, at: '2026-11-29T00:00:00.000Z', reminded: false })

  it('gộp nhiều farm thành một danh sách: đã nhắc trước, rồi mới nhất trước', () => {
    const at = (id: string, time: string, reminded = false) => ({ ...makeItem(id), at: time, reminded })
    const merged = mergeQueueGroups([
      [{ kind: 'report_conclusion', total: 2, items: [at('a1', '2026-11-28T00:00:00.000Z'), at('a2', '2026-11-20T00:00:00.000Z')] }],
      [{ kind: 'report_conclusion', total: 2, items: [at('b1', '2026-11-29T00:00:00.000Z'), at('b2', '2026-11-10T00:00:00.000Z', true)] }],
    ])
    expect(findQueueGroup(merged, 'report_conclusion')?.items.map(item => item.id)).toEqual(['b2', 'b1', 'a1', 'a2'])
  })

  it('gộp nhiều farm: cộng tổng, nối việc đầu', () => {
    const merged = mergeQueueGroups([
      [{ kind: 'alert_verdict', total: 2, items: [makeItem('a')] }],
      [
        { kind: 'alert_verdict', total: 1, items: [makeItem('b')] },
        { kind: 'parameter_review', total: 3, items: [makeItem('c')] },
      ],
    ])
    expect(findQueueGroup(merged, 'alert_verdict')).toEqual({ kind: 'alert_verdict', total: 3, items: [makeItem('a'), makeItem('b')] })
    expect(findQueueGroup(merged, 'parameter_review')?.total).toBe(3)
  })
})

describe('danh sách đầy đủ của báo cáo chờ kết luận, ngày lệch', () => {
  it('khoảng ngày lệch 14 ngày tính cả hôm nay', () => {
    expect(getDisagreementWindow('2026-11-30')).toEqual({ from: '2026-11-17', to: '2026-11-30' })
  })

  it('báo cáo và ngày lệch thành việc có tiêu đề như hàng việc chờ', () => {
    const report = {
      _id: 'r1',
      farm_id: 'f1',
      house_id: 'h1',
      house_name: 'Nhà A',
      kind: 'WEEKLY' as const,
      period_start: '2026-11-23',
      period_end: '2026-11-29',
      generated_at: '2026-11-30T00:00:00.000Z',
      has_conclusion: false,
    }
    expect(reportToQueueItem(report, true)).toEqual({
      id: 'r1',
      title: 'Báo cáo tuần đến 29/11/2026',
      house_name: 'Nhà A',
      at: '2026-11-30T00:00:00.000Z',
      reminded: true,
    })
    const day = {
      day_id: 'd1',
      house_id: 'h1',
      house_name: 'Nhà A',
      date: '2026-11-28',
      current_status: 'GOOD' as const,
      current_reasons: [],
      disagreements: [],
    }
    expect(disagreementToQueueItem(day).title).toBe('Ngày 28/11/2026 lệch đánh giá')
  })
})
