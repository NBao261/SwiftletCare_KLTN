import { describe, expect, it } from 'vitest'

import { notificationScope, notificationTarget } from '@/constants/notificationTargets'
import type { NotificationRefKind } from '@/types'

const of = (kind: NotificationRefKind, id = 'x1') => ({ ref: { kind, id } })

describe('notificationTarget (EXPERT-FR-007, todo-audit-1118 W-03)', () => {
  it('cảnh báo: chuyên gia mở màn kết luận, Farm Owner mở trang Cảnh báo', () => {
    expect(notificationTarget(of('alert', 'a1'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/alert-verdicts?alertId=a1' })
    expect(notificationTarget(of('alert', 'a1'), 'FARM_OWNER')).toEqual({ path: '/alerts?highlight=a1' })
  })

  it('báo cáo sức khỏe mở trang báo cáo qua history state, không đưa id lên URL', () => {
    expect(notificationTarget(of('health_report', 'r1'), 'FARM_OWNER')).toEqual({ path: '/health/report', state: { reportId: 'r1' } })
  })

  it('mục duyệt, đề xuất, lịch sử quyết định mở khu chuyên gia khi role vào được', () => {
    // mục duyệt mở đúng thẻ (mã qua history state), đề xuất hệ số mở thẳng tab Đề xuất
    expect(notificationTarget(of('parameter_review', 'p1'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/reviews', state: { reviewId: 'p1' } })
    expect(notificationTarget(of('coefficient_proposal', 'c1'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/reviews?tab=proposals', state: { reviewId: 'c1' } })
    expect(notificationTarget(of('expert_decision'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/history' })
  })

  it('việc Farm Owner gửi chuyên gia duyệt hoặc nhắc mở đúng trang của chuyên gia (BR-22)', () => {
    expect(notificationTarget(of('weather_rules'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/weather-rules' })
    expect(notificationTarget(of('config_profile'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/profiles' })
    expect(notificationTarget(of('recommendation_rule'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/recommendation-rules' })
    expect(notificationTarget(of('harvest_cycle'), 'DOMAIN_EXPERT')).toEqual({ path: '/domain-expert/reports?tab=harvest-cycles' })
  })

  it('role không vào được trang đích thì chỉ đánh dấu đã đọc (null), không đưa về /403', () => {
    expect(notificationTarget(of('health_day'), 'ADMIN')).toBeNull()
  })

  it('Work Order, thao tác thiết bị, ngày đánh giá', () => {
    // mở đúng phiếu, đúng thiết bị, đúng ngày: mã đi qua history state
    expect(notificationTarget(of('work_order', 'w1'), 'FARM_OWNER')).toEqual({ path: '/work-orders', state: { workOrderId: 'w1' } })
    // Thợ làm phiếu trên web từ G-33: thông báo phiếu mở đúng phiếu
    expect(notificationTarget(of('work_order', 'w1'), 'FARM_TECHNICIAN')).toEqual({ path: '/work-orders', state: { workOrderId: 'w1' } })
    expect(notificationTarget(of('device_action', 'd1'), 'FARM_OWNER')).toEqual({ path: '/devices', state: { deviceId: 'd1' } })
    // trang Thiết bị của Administrator không có ngăn chi tiết theo mã
    expect(notificationTarget(of('device_action', 'd1'), 'ADMIN')).toEqual({ path: '/devices' })
    expect(notificationTarget(of('health_day', 'h1'), 'FARM_OWNER')).toEqual({ path: '/health', state: { healthDayId: 'h1' } })
    // Thợ đánh giá ngày trên web từ G-33
    expect(notificationTarget(of('health_day', 'h1'), 'FARM_TECHNICIAN')).toEqual({ path: '/health', state: { healthDayId: 'h1' } })
  })

  it('không có ref: Administrator mở yêu cầu tài khoản, role khác không mở trang nào', () => {
    expect(notificationTarget({ ref: null }, 'ADMIN')).toEqual({ path: '/account-requests' })
    expect(notificationTarget({ ref: null }, 'FARM_OWNER')).toBeNull()
  })
  it('Administrator: kế hoạch lắp đặt mở đúng kế hoạch, phiếu cần thiết bị thay mở trang cấp máy thay, không rơi vào yêu cầu xoá tài khoản', () => {
    expect(notificationTarget(of('installation_plan', 'p1'), 'ADMIN')).toEqual({ path: '/system/installation-plans', state: { installationPlanId: 'p1' } })
    expect(notificationTarget(of('work_order', 'w1'), 'ADMIN')).toEqual({ path: '/system/replacement-requests' })
    // Chủ nhà yến, Kỹ thuật viên mở trang nhà của kế hoạch; không rõ nhà thì chỉ đánh dấu đã đọc
    const placed = { ...of('installation_plan', 'p1'), farm_id: 'f1', house_id: 'h1' }
    expect(notificationTarget(placed, 'FARM_OWNER')).toEqual({ path: '/farms/f1/houses/h1' })
    expect(notificationTarget(placed, 'FARM_TECHNICIAN')).toEqual({ path: '/farms/f1/houses/h1' })
    expect(notificationTarget(of('installation_plan', 'p1'), 'FARM_OWNER')).toBeNull()
  })

  it('lời mời vào trang trại mở trang tìm lời mời để chấp nhận hay từ chối, với mọi role được mời', () => {
    for (const role of ['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'] as const) {
      expect(notificationTarget(of('invitation', 'i1'), role)).toEqual({ path: '/invitations/received/i1' })
    }
  })
})

describe('notificationScope: khung lọc đặt trước khi mở mục', () => {
  const placed = { ref: { kind: 'work_order' as const, id: 'w1' }, farm_id: 'f1', house_id: 'h1' }

  it('lấy farm và nhà của thông báo; không có nhà thì để trống', () => {
    expect(notificationScope(placed, 'FARM_OWNER')).toEqual({ farmId: 'f1', houseId: 'h1' })
    expect(notificationScope({ ...placed, house_id: null }, 'DOMAIN_EXPERT')).toEqual({ farmId: 'f1', houseId: '' })
  })

  it('không đặt khi không rõ nơi, với Administrator và với lời mời', () => {
    expect(notificationScope({ ...placed, farm_id: null }, 'FARM_OWNER')).toBeNull()
    expect(notificationScope(placed, 'ADMIN')).toBeNull()
    expect(notificationScope({ ...placed, ref: { kind: 'invitation', id: 'i1' } }, 'FARM_OWNER')).toBeNull()
  })
})
