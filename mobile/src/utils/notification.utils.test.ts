import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals'
import type { InAppNotification } from '@/types'
import {
  affectsAlerts,
  affectsWorkOrders,
  createRecentIdSet,
  createTrailingRunner,
  findNotificationInPages,
  getNotificationActionLabel,
  getNotificationGroup,
  getNotificationTarget,
  getPushTarget,
  markReadInPages,
  type NotificationPages,
  prependNotification,
  removeFromPages,
} from '@/utils/notification.utils'

// Thông báo tối thiểu cho test
function buildNotification(id: string, overrides: Partial<InAppNotification> = {}): InAppNotification {
  return {
    _id: id,
    title: 'Tiêu đề',
    body: 'Nội dung',
    ref: null,
    read_at: null,
    created_at: '2026-11-11T01:00:00.000Z',
    ...overrides,
  }
}

// Hai trang cache như useNotifications
function buildPages(): NotificationPages {
  return {
    pages: [
      { data: [buildNotification('n2'), buildNotification('n1', { read_at: '2026-11-11T02:00:00.000Z' })], meta: { total: 3 } },
      { data: [buildNotification('n0')], meta: { total: 3 } },
    ],
    pageParams: [1, 2],
  }
}

describe('getNotificationTarget', () => {
  it('cảnh báo mở cảnh báo, báo cáo mở báo cáo, còn lại mở trang chi tiết', () => {
    expect(getNotificationTarget(buildNotification('a', { ref: { kind: 'alert', id: 'alert-1' } }))).toEqual({
      kind: 'alert',
      alertId: 'alert-1',
    })
    expect(getNotificationTarget(buildNotification('b', { ref: { kind: 'health_report', id: 'report-1' } }))).toEqual({
      kind: 'report',
      reportId: 'report-1',
    })
    expect(getNotificationTarget(buildNotification('c', { ref: { kind: 'expert_decision', id: 'audit-1' } }))).toEqual({
      kind: 'expertActivity',
    })
    expect(getNotificationTarget(buildNotification('d'))).toEqual({ kind: 'detail', notificationId: 'd' })
  })

  it('lời mời vào farm trả lời ngay trên trang chi tiết, không có nút mở màn khác', () => {
    const target = getNotificationTarget(buildNotification('i', { ref: { kind: 'invitation', id: 'invitation-1' } }))
    expect(target).toEqual({ kind: 'invitation', invitationId: 'invitation-1' })
    expect(getNotificationActionLabel(target)).toBeNull()
  })

  it('việc chờ chuyên gia duyệt mở Việc chờ chuyên gia; luật bù thời tiết mở mục đó của nhà', () => {
    for (const kind of ['parameter_review', 'coefficient_proposal'] as const) {
      expect(getNotificationTarget(buildNotification('e', { ref: { kind, id: 'item-1' } }))).toEqual({ kind: 'expertQueue' })
    }
    expect(getNotificationTarget(buildNotification('f', { ref: { kind: 'weather_rules', id: 'house-1' } }))).toEqual({
      kind: 'weatherRules',
      houseId: 'house-1',
    })
    expect(getNotificationTarget(buildNotification('g', { ref: { kind: 'config_profile', id: 'profile-1' } }))).toEqual({
      kind: 'configProfile',
      profileId: 'profile-1',
    })
  })

  it('quyết định của chuyên gia và cảnh báo làm tải lại cảnh báo, báo cáo thì không', () => {
    expect(affectsAlerts(buildNotification('a', { ref: { kind: 'expert_decision', id: 'x' } }))).toBe(true)
    expect(affectsAlerts(buildNotification('b', { ref: { kind: 'alert', id: 'x' } }))).toBe(true)
    expect(affectsAlerts(buildNotification('c', { ref: { kind: 'health_report', id: 'x' } }))).toBe(false)
    expect(affectsAlerts(buildNotification('d'))).toBe(false)
  })

  it('thông báo Work Order, cảnh báo và quyết định của chuyên gia làm tải lại Work Order', () => {
    expect(affectsWorkOrders(buildNotification('a', { ref: { kind: 'work_order', id: 'x' } }))).toBe(true)
    expect(affectsWorkOrders(buildNotification('b', { ref: { kind: 'alert', id: 'x' } }))).toBe(true)
    expect(affectsWorkOrders(buildNotification('c', { ref: { kind: 'expert_decision', id: 'x' } }))).toBe(true)
    expect(affectsWorkOrders(buildNotification('d', { ref: { kind: 'health_report', id: 'x' } }))).toBe(false)
  })
})

describe('cache thông báo', () => {
  it('tìm thấy thông báo ở mọi trang, không có thì null', () => {
    expect(findNotificationInPages(buildPages(), 'n0')?._id).toBe('n0')
    expect(findNotificationInPages(buildPages(), 'khong-co')).toBeNull()
    expect(findNotificationInPages(undefined, 'n0')).toBeNull()
  })

  it('chèn thông báo mới lên đầu trang 1 và tăng total; đã có thì giữ nguyên', () => {
    const pages = buildPages()
    const next = prependNotification(pages, buildNotification('n3'))
    expect(next?.pages[0].data.map(notification => notification._id)).toEqual(['n3', 'n2', 'n1'])
    expect(next?.pages[0].meta?.total).toBe(4)
    expect(prependNotification(pages, buildNotification('n1'))).toBe(pages)
    expect(prependNotification(undefined, buildNotification('n3'))).toBeUndefined()
  })

  it('đánh dấu đã đọc một thông báo hoặc tất cả, giữ thời điểm đọc cũ', () => {
    const readAt = '2026-11-11T05:00:00.000Z'
    const one = markReadInPages(buildPages(), 'n2', readAt)
    expect(one?.pages[0].data[0].read_at).toBe(readAt)
    expect(one?.pages[1].data[0].read_at).toBeNull()
    const all = markReadInPages(buildPages(), null, readAt)
    expect(all?.pages.flatMap(page => page.data).every(notification => notification.read_at !== null)).toBe(true)
    expect(all?.pages[0].data[1].read_at).toBe('2026-11-11T02:00:00.000Z')
  })
})

describe('createRecentIdSet', () => {
  it('nhớ id vừa nhận, quên id cũ nhất khi vượt giới hạn, xoá hết khi clear', () => {
    const recent = createRecentIdSet(2)
    recent.add('a')
    recent.add('b')
    recent.add('c')
    expect(recent.has('a')).toBe(false)
    expect(recent.has('c')).toBe(true)
    recent.clear()
    expect(recent.has('c')).toBe(false)
  })
})

describe('createTrailingRunner', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  it('nhiều lần gọi dồn dập chỉ chạy một lần ở cuối; huỷ thì không chạy', () => {
    const run = jest.fn()
    const runner = createTrailingRunner(run, 400)
    runner.schedule()
    jest.advanceTimersByTime(300)
    runner.schedule()
    runner.schedule()
    jest.advanceTimersByTime(399)
    expect(run).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    expect(run).toHaveBeenCalledTimes(1)
    runner.schedule()
    runner.cancel()
    jest.advanceTimersByTime(400)
    expect(run).toHaveBeenCalledTimes(1)
  })
})

describe('getPushTarget', () => {
  it('push cảnh báo mở cảnh báo, push báo cáo mở báo cáo, còn lại hoặc data lạ thì mở chuông', () => {
    expect(getPushTarget({ kind: 'alert', id: 'alert-1' })).toEqual({ kind: 'alert', alertId: 'alert-1' })
    expect(getPushTarget({ kind: 'health_report', id: 'report-1' })).toEqual({ kind: 'report', reportId: 'report-1' })
    expect(getPushTarget({ kind: 'expert_decision', id: 'audit-1' })).toEqual({ kind: 'bell' })
    expect(getPushTarget({ kind: 'alert' })).toEqual({ kind: 'bell' })
    expect(getPushTarget(null)).toEqual({ kind: 'bell' })
  })

  it('push và thông báo ngày đánh giá mở đúng ngày của nhà (MF-06)', () => {
    expect(getPushTarget({ kind: 'health_day', id: 'day-1' })).toEqual({ kind: 'healthDay', dayId: 'day-1' })
    expect(getNotificationTarget(buildNotification('f', { ref: { kind: 'health_day', id: 'day-1' } }))).toEqual({
      kind: 'healthDay',
      dayId: 'day-1',
    })
  })

  it('hồ sơ cấu hình, luật khuyến nghị mở đúng hồ sơ / luật đó; push vẫn mở chuông', () => {
    expect(getNotificationTarget(buildNotification('r', { ref: { kind: 'recommendation_rule', id: 'rule-1' } }))).toEqual({
      kind: 'recommendationRule',
      ruleId: 'rule-1',
    })
    for (const kind of ['config_profile', 'recommendation_rule'] as const) {
      expect(getPushTarget({ kind, id: 'target-1' })).toEqual({ kind: 'bell' })
    }
  })

  it('push và thông báo Work Order mở chi tiết Work Order (G-21)', () => {
    expect(getPushTarget({ kind: 'work_order', id: 'wo-1' })).toEqual({ kind: 'workOrder', workOrderId: 'wo-1' })
    expect(getNotificationTarget(buildNotification('e', { ref: { kind: 'work_order', id: 'wo-1' } }))).toEqual({
      kind: 'workOrder',
      workOrderId: 'wo-1',
    })
  })
})

describe('đích của kế hoạch lắp đặt và thiết bị', () => {
  it('kế hoạch lắp đặt mở trang kế hoạch của nhà; thiếu nhà thì ở trang chi tiết', () => {
    const ref = { kind: 'installation_plan', id: 'plan-1' } as const
    expect(getNotificationTarget(buildNotification('p', { ref, house_id: 'house-1' }))).toEqual({
      kind: 'installationPlan',
      houseId: 'house-1',
    })
    expect(getNotificationTarget(buildNotification('q', { ref, house_id: null }))).toEqual({
      kind: 'detail',
      notificationId: 'q',
    })
    expect(getNotificationTarget(buildNotification('s', { ref }))).toEqual({ kind: 'detail', notificationId: 's' })
  })

  it('thao tác trên thiết bị mở màn Thiết bị với đúng thiết bị', () => {
    expect(getNotificationTarget(buildNotification('d', { ref: { kind: 'device_action', id: 'node-1' } }))).toEqual({
      kind: 'device',
      deviceId: 'node-1',
    })
    expect(getNotificationTarget(buildNotification('e', { ref: { kind: 'device_action', id: '' } }))).toEqual({
      kind: 'detail',
      notificationId: 'e',
    })
  })
})

describe('getNotificationActionLabel', () => {
  it('thông báo có việc thì có nút, thông báo chỉ để đọc thì không', () => {
    expect(getNotificationActionLabel({ kind: 'workOrder', workOrderId: 'w' })).toBe('Mở phiếu')
    expect(getNotificationActionLabel({ kind: 'harvestCycle', cycleId: 'c' })).toBe('Xem mùa vụ')
    expect(getNotificationActionLabel({ kind: 'detail', notificationId: 'n' })).toBeNull()
  })

  it('kế hoạch lắp đặt và thiết bị có nút mở', () => {
    expect(getNotificationActionLabel({ kind: 'installationPlan', houseId: 'h' })).toBe('Mở kế hoạch lắp đặt')
    expect(getNotificationActionLabel({ kind: 'device', deviceId: 'd' })).toBe('Xem thiết bị')
  })

  it('mùa vụ mở màn Thu hoạch', () => {
    expect(getNotificationTarget(buildNotification('h', { ref: { kind: 'harvest_cycle', id: 'cycle-1' } }))).toEqual({
      kind: 'harvestCycle',
      cycleId: 'cycle-1',
    })
  })
})

describe('getNotificationGroup', () => {
  it('lời nhắc nhận theo tiêu đề, còn lại theo ref', () => {
    expect(
      getNotificationGroup(buildNotification('r', { title: 'Nhắc việc: Demo nhờ viết kết luận mùa vụ', ref: { kind: 'harvest_cycle', id: 'c' } })),
    ).toBe('reminder')
    expect(getNotificationGroup(buildNotification('p', { ref: { kind: 'parameter_review', id: 'x' } }))).toBe('review')
    expect(getNotificationGroup(buildNotification('w', { ref: { kind: 'weather_rules', id: 'x' } }))).toBe('review')
    expect(getNotificationGroup(buildNotification('h', { ref: { kind: 'harvest_cycle', id: 'x' } }))).toBe('harvest')
    expect(getNotificationGroup(buildNotification('o'))).toBe('other')
  })
})

describe('removeFromPages', () => {
  it('bỏ dòng đã xoá và giảm meta.total', () => {
    const pages = {
      pageParams: [1],
      pages: [{ success: true, data: [buildNotification('a'), buildNotification('b', { read_at: '2026-11-30T00:00:00.000Z' })], meta: { page: 1, limit: 20, total: 2 } }],
    }
    const next = removeFromPages(pages, item => Boolean(item.read_at))
    expect(next?.pages[0].data.map(item => item._id)).toEqual(['a'])
    expect(next?.pages[0].meta?.total).toBe(1)
    expect(removeFromPages(pages, () => false)).toBe(pages)
  })
})
