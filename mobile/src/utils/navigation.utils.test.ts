import { describe, expect, it } from '@jest/globals'
import type { Role, User } from '@/types'
import {
  RETURN_TO_HOME,
  RETURN_TO_NOTIFICATIONS,
  buildAlertReturnTo,
  buildHouseReturnTo,
  getBirdTrendTarget,
  isPreviousRoute,
  isRootStackReturnTo,
  isRouteBelow,
  isSafeReturnTo,
} from '@/utils/navigation.utils'

describe('isSafeReturnTo', () => {
  it('nhận đường dẫn tab và chi tiết cảnh báo', () => {
    expect(isSafeReturnTo(RETURN_TO_HOME)).toBe(true)
    expect(isSafeReturnTo(buildHouseReturnTo('house-1'))).toBe(true)
    expect(isSafeReturnTo(buildAlertReturnTo('alert-1'))).toBe(true)
    expect(isSafeReturnTo(RETURN_TO_NOTIFICATIONS)).toBe(true)
  })

  it('từ chối chuỗi rỗng, không phải chuỗi, link ngoài và đường dẫn lạ', () => {
    expect(isSafeReturnTo(undefined)).toBe(false)
    expect(isSafeReturnTo('')).toBe(false)
    expect(isSafeReturnTo(['/(tabs)/home'])).toBe(false)
    expect(isSafeReturnTo('https://example.com')).toBe(false)
    expect(isSafeReturnTo('/(auth)/login')).toBe(false)
    expect(isSafeReturnTo('/(tabs)/../(auth)/login')).toBe(false)
    expect(isSafeReturnTo('/(tabs)/home?x=1')).toBe(false)
  })
})

describe('buildHouseReturnTo / buildAlertReturnTo', () => {
  it('mã hoá id để không chèn được đường dẫn khác', () => {
    expect(buildHouseReturnTo('a/b')).toBe('/(tabs)/farms/a%2Fb')
    expect(buildAlertReturnTo('x')).toBe('/alert/x')
  })
})

describe('isPreviousRoute', () => {
  const state = {
    index: 2,
    routes: [
      { name: '(tabs)' },
      { name: 'alert/[alertId]', params: { alertId: 'alert-1' } },
      { name: 'work-orders/[workOrderId]', params: { workOrderId: 'wo-1' } },
    ],
  }

  it('màn ngay dưới đúng route và đúng tham số thì là màn trước', () => {
    expect(isPreviousRoute(state, 'alert/[alertId]', { alertId: 'alert-1' })).toBe(true)
  })

  it('khác tham số, khác route hoặc không có màn dưới thì không phải', () => {
    expect(isPreviousRoute(state, 'alert/[alertId]', { alertId: 'alert-2' })).toBe(false)
    expect(isPreviousRoute(state, 'work-orders/[workOrderId]', { workOrderId: 'wo-1' })).toBe(false)
    expect(isPreviousRoute({ index: 0, routes: [{ name: '(tabs)' }] }, '(tabs)', {})).toBe(false)
    expect(isPreviousRoute(undefined, 'alert/[alertId]', { alertId: 'alert-1' })).toBe(false)
  })
})

describe('isRouteBelow', () => {
  const state = {
    index: 3,
    routes: [
      { name: '(tabs)' },
      { name: 'notifications/index' },
      { name: 'notifications/[notificationId]', params: { notificationId: 'notification-1' } },
      { name: 'maintenance/index' },
    ],
  }

  it('màn chuông nằm dưới màn hiện tại (dù không ngay dưới) thì có', () => {
    expect(isRouteBelow(state, 'notifications/index')).toBe(true)
  })

  it('màn hiện tại, màn không có trong stack hoặc chưa có stack thì không', () => {
    expect(isRouteBelow(state, 'maintenance/index')).toBe(false)
    expect(isRouteBelow(state, 'alert/[alertId]')).toBe(false)
    expect(isRouteBelow({ index: 0, routes: [{ name: 'notifications/index' }] }, 'notifications/index')).toBe(false)
    expect(isRouteBelow(undefined, 'notifications/index')).toBe(false)
  })
})

describe('isRootStackReturnTo', () => {
  it('chi tiết cảnh báo và chuông là màn của stack gốc, màn trong tab thì không', () => {
    expect(isRootStackReturnTo(buildAlertReturnTo('alert-1'))).toBe(true)
    expect(isRootStackReturnTo(RETURN_TO_NOTIFICATIONS)).toBe(true)
    expect(isRootStackReturnTo(RETURN_TO_HOME)).toBe(false)
    expect(isRootStackReturnTo(buildHouseReturnTo('house-1'))).toBe(false)
  })
})

describe('getBirdTrendTarget', () => {
  // Tài khoản mẫu chỉ khác nhau ở role
  const buildUser = (role: Role) => ({ _id: 'user-1', role }) as User

  it('kỹ thuật viên mở tab Lịch sử của màn nhà, chủ trại và chuyên gia mở Phân tích › Đàn chim', () => {
    expect(getBirdTrendTarget(buildUser('FARM_TECHNICIAN'), 'house-1', '/notifications')).toEqual({
      pathname: '/(tabs)/farms/[houseId]',
      params: { houseId: 'house-1', tab: 'history', returnTo: '/notifications' },
    })
    const ownerTarget = { pathname: '/(tabs)/analytics', params: { houseId: 'house-1', tab: 'birds', returnTo: '/alerts' } }
    expect(getBirdTrendTarget(buildUser('FARM_OWNER'), 'house-1', '/alerts')).toEqual(ownerTarget)
    expect(getBirdTrendTarget(buildUser('DOMAIN_EXPERT'), 'house-1', '/alerts')).toEqual(ownerTarget)
    expect(getBirdTrendTarget(null, 'house-1', '/alerts')).toEqual(ownerTarget)
  })
})
