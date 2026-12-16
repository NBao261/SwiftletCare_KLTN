import { describe, expect, it } from '@jest/globals'
import type { Role, User } from '@/types'
import {
  RETURN_TO_DEVICES,
  RETURN_TO_HOME,
  RETURN_TO_NOTIFICATIONS,
  buildAlertReturnTo,
  buildHouseReturnTo,
  buildNotificationReturnTo,
  buildWorkOrderReturnTo,
  findHouseScreenBelow,
  getBirdTrendTarget,
  getScreenInstanceId,
  isPreviousRoute,
  isRootStackReturnTo,
  isSafeReturnTo,
} from '@/utils/navigation.utils'

describe('isSafeReturnTo', () => {
  it('nhận đường dẫn tab và chi tiết cảnh báo', () => {
    expect(isSafeReturnTo(RETURN_TO_HOME)).toBe(true)
    expect(isSafeReturnTo(buildHouseReturnTo('house-1'))).toBe(true)
    expect(isSafeReturnTo(buildAlertReturnTo('alert-1'))).toBe(true)
    expect(isSafeReturnTo(RETURN_TO_NOTIFICATIONS)).toBe(true)
    expect(isSafeReturnTo(RETURN_TO_DEVICES)).toBe(true)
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

  it('kỹ thuật viên mở trang Phân tích của nhà, chủ trại và chuyên gia mở tab Phân tích, cùng mục Đàn chim', () => {
    expect(getBirdTrendTarget(buildUser('FARM_TECHNICIAN'), 'house-1', '/notifications')).toEqual({
      pathname: '/house-analytics',
      params: { houseId: 'house-1', tab: 'birds', returnTo: '/notifications' },
    })
    const ownerTarget = { pathname: '/(tabs)/analytics', params: { houseId: 'house-1', tab: 'birds', returnTo: '/alerts' } }
    expect(getBirdTrendTarget(buildUser('FARM_OWNER'), 'house-1', '/alerts')).toEqual(ownerTarget)
    expect(getBirdTrendTarget(buildUser('DOMAIN_EXPERT'), 'house-1', '/alerts')).toEqual(ownerTarget)
    expect(getBirdTrendTarget(null, 'house-1', '/alerts')).toEqual(ownerTarget)
  })
})

describe('findHouseScreenBelow', () => {
  const tabsWithHouse = (houseId: string, extra: Record<string, string> = {}) => ({
    name: '(tabs)',
    state: {
      index: 1,
      routes: [
        { name: 'home' },
        {
          name: 'farms',
          state: {
            index: 1,
            routes: [{ name: 'index' }, { name: '[houseId]/index', params: { houseId, ...extra } }],
          },
        },
      ],
    },
  })

  it('trả tham số màn nhà khi màn nhà đó nằm ngay dưới các màn của stack gốc', () => {
    const state = {
      index: 2,
      routes: [
        tabsWithHouse('h1', { returnTo: '/(tabs)/home' }),
        { name: 'work-orders/[workOrderId]' },
        { name: 'alert/[alertId]' },
      ],
    }
    expect(findHouseScreenBelow(state, 'h1')).toEqual({ houseId: 'h1', returnTo: '/(tabs)/home' })
  })

  it('null khi màn dưới là nhà khác, tab khác hoặc không có bộ tab', () => {
    const otherHouse = { index: 1, routes: [tabsWithHouse('h2'), { name: 'alert/[alertId]' }] }
    expect(findHouseScreenBelow(otherHouse, 'h1')).toBeNull()
    const homeTab = {
      index: 1,
      routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'home' }] } }, { name: 'alert/[alertId]' }],
    }
    expect(findHouseScreenBelow(homeTab, 'h1')).toBeNull()
    expect(findHouseScreenBelow({ index: 0, routes: [{ name: 'alert/[alertId]' }] }, 'h1')).toBeNull()
    expect(findHouseScreenBelow(undefined, 'h1')).toBeNull()
  })

  it('nhận cả tab Cảnh báo mở từ màn nhà đó (returnTo) khi tab Trang trại còn giữ màn nhà', () => {
    const tabs = (alertsReturnTo: string) => {
      const base = tabsWithHouse('h1')
      return {
        ...base,
        state: {
          index: 2,
          routes: [
            ...base.state.routes,
            { name: 'alerts', state: { index: 0, routes: [{ name: 'index', params: { returnTo: alertsReturnTo } }] } },
          ],
        },
      }
    }
    const fromHouse = { index: 1, routes: [tabs('/(tabs)/farms/h1'), { name: 'alert/[alertId]' }] }
    expect(findHouseScreenBelow(fromHouse, 'h1')).toEqual({ houseId: 'h1' })
    const fromHome = { index: 1, routes: [tabs('/(tabs)/home'), { name: 'alert/[alertId]' }] }
    expect(findHouseScreenBelow(fromHome, 'h1')).toBeNull()
    // Tab một màn không có stack riêng: route tab mang tên alerts/index và giữ tham số của chính nó
    const base = tabsWithHouse('h1')
    const singleScreenTab = {
      index: 1,
      routes: [
        {
          ...base,
          state: { index: 2, routes: [...base.state.routes, { name: 'alerts/index', params: { returnTo: '/(tabs)/farms/h1' } }] },
        },
        { name: 'alert/[alertId]' },
      ],
    }
    expect(findHouseScreenBelow(singleScreenTab, 'h1')).toEqual({ houseId: 'h1' })
  })

  it('lấy bộ tab gần nhất bên dưới khi stack gốc có hai bộ tab', () => {
    const state = {
      index: 3,
      routes: [tabsWithHouse('h1'), { name: 'notifications/index' }, tabsWithHouse('h2'), { name: 'alert/[alertId]' }],
    }
    expect(findHouseScreenBelow(state, 'h1')).toBeNull()
    expect(findHouseScreenBelow(state, 'h2')).toEqual({ houseId: 'h2' })
  })
})

describe('buildNotificationReturnTo', () => {
  it('là đường dẫn trang chi tiết thông báo và qua được isSafeReturnTo', () => {
    expect(buildNotificationReturnTo('n1')).toBe('/notifications/n1')
    expect(isSafeReturnTo(buildNotificationReturnTo('n1'))).toBe(true)
    expect(isRootStackReturnTo(buildNotificationReturnTo('n1'))).toBe(true)
  })
})

describe('buildWorkOrderReturnTo', () => {
  it('là đường dẫn chi tiết phiếu, màn của stack gốc, qua được isSafeReturnTo', () => {
    expect(buildWorkOrderReturnTo('w1')).toBe('/work-orders/w1')
    expect(isSafeReturnTo(buildWorkOrderReturnTo('w1'))).toBe(true)
    expect(isRootStackReturnTo(buildWorkOrderReturnTo('w1'))).toBe(true)
  })
})

describe('getScreenInstanceId', () => {
  it('cùng màn, cùng tham số (thứ tự nào cũng được) thì cùng khoá', () => {
    expect(getScreenInstanceId('work-orders/index', { allFarms: '1', houseId: 'h1' })).toBe(
      getScreenInstanceId('work-orders/index', { houseId: 'h1', allFarms: '1' }),
    )
  })

  it('khác tên màn hay khác một tham số là màn khác', () => {
    const key = getScreenInstanceId('alert/[alertId]', { alertId: 'a1' })
    expect(getScreenInstanceId('alert/[alertId]', { alertId: 'a2' })).not.toBe(key)
    expect(getScreenInstanceId('alert/[alertId]', { alertId: 'a1', returnTo: '/devices' })).not.toBe(key)
    expect(getScreenInstanceId('work-orders/[workOrderId]', { workOrderId: 'a1' })).not.toBe(key)
  })

  it('bỏ tham số nội bộ expo-router thêm vào và tham số undefined', () => {
    expect(
      getScreenInstanceId('maintenance/index', { __internal_expo_router_no_animation: true, planId: undefined, allFarms: '1' }),
    ).toBe(getScreenInstanceId('maintenance/index', { allFarms: '1' }))
  })
})
