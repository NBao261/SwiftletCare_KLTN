import { beforeEach, describe, expect, it, jest } from '@jest/globals'
import { preferenceStateStorage } from '@/services/storage/preferenceStorage'
import { EMPTY_FARM_PREFS, migrateFarmPrefs, useFarmPrefsStore } from '@/stores/farmPrefsStore'

// Kho file cần module native: trong test thay bằng kho trong bộ nhớ
jest.mock('@/services/storage/preferenceStorage', () => {
  const values = new Map<string, string>()
  return {
    preferenceStateStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  }
})

describe('farmPrefsStore', () => {
  beforeEach(() => {
    useFarmPrefsStore.setState({ byUserId: {} })
  })

  it('lưu riêng theo tài khoản', () => {
    const { setLastHouse, setLastZone } = useFarmPrefsStore.getState()
    setLastHouse('user-a', 'farm-1', 'house-2')
    setLastZone('user-a', 'house-2', 'zone-1')
    setLastHouse('user-b', 'farm-1', 'house-1')
    const { byUserId } = useFarmPrefsStore.getState()
    expect(byUserId['user-a'].lastHouseIdByFarm).toEqual({ 'farm-1': 'house-2' })
    expect(byUserId['user-a'].lastZoneIdByHouse).toEqual({ 'house-2': 'zone-1' })
    expect(byUserId['user-b'].lastHouseIdByFarm).toEqual({ 'farm-1': 'house-1' })
  })

  it('tài khoản chưa lưu gì không làm đổi giá trị mặc định dùng chung', () => {
    useFarmPrefsStore.getState().setCameraCollapsed('user-a', true)
    expect(useFarmPrefsStore.getState().byUserId['user-a'].isCameraCollapsed).toBe(true)
    expect(EMPTY_FARM_PREFS.isCameraCollapsed).toBe(false)
  })
})

describe('migrateFarmPrefs', () => {
  it('bản cũ: giữ mọi lựa chọn, bỏ bộ lọc tab Cảnh báo đã lưu (từ bản 5 không lưu nữa); cũ hơn bản 2 thì bỏ hết', () => {
    const migrated = migrateFarmPrefs(
      {
        byUserId: {
          'user-1': {
            ...EMPTY_FARM_PREFS,
            lastZoneIdByHouse: { 'house-1': 'zone-1' },
            alerts: { farmId: 'farm-1', houseId: 'house-1', verdict: 'pending' },
          },
        },
      },
      4,
    )
    const prefs = migrated.byUserId['user-1']
    expect(prefs?.lastZoneIdByHouse).toEqual({ 'house-1': 'zone-1' })
    expect(prefs?.alerts).toBeUndefined()
    expect(migrateFarmPrefs({ byUserId: { 'user-1': EMPTY_FARM_PREFS } }, 1)).toEqual({ byUserId: {} })
  })

  it('bản 5: bỏ tab và mục đang xem ở Phân tích để mở lại app là về tab đầu; giữ khoảng, chỉ số', () => {
    const migrated = migrateFarmPrefs(
      {
        byUserId: {
          'user-1': {
            ...EMPTY_FARM_PREFS,
            analytics: { tab: 'harvest', sectionByGroup: { houses: 'harvest' }, range: '30d', metric: 'humidity' },
          },
        },
      },
      5,
    )
    expect(migrated.byUserId['user-1']?.analytics).toEqual({ range: '30d', metric: 'humidity' })
  })

  it('bản 6: bỏ nhà ghim lưu trên máy (từ bản 7 ghim ở backend theo tài khoản), giữ lựa chọn khác', () => {
    const migrated = migrateFarmPrefs(
      { byUserId: { 'user-1': { ...EMPTY_FARM_PREFS, currentFarmId: 'farm-1', pinnedHouseIds: ['house-1'] } } },
      6,
    )
    const prefs = migrated.byUserId['user-1']
    expect(prefs?.currentFarmId).toBe('farm-1')
    expect(prefs && 'pinnedHouseIds' in prefs).toBe(false)
  })
})

describe('lưu xuống máy', () => {
  it('bộ lọc tab Cảnh báo chỉ giữ trong phiên, không ghi xuống máy; lựa chọn khác vẫn lưu', () => {
    const { setAlertsPrefs, setLastZone } = useFarmPrefsStore.getState()
    setLastZone('user-a', 'house-1', 'zone-1')
    setAlertsPrefs('user-a', { verdict: 'pending' })
    expect(useFarmPrefsStore.getState().byUserId['user-a'].alerts).toEqual({ verdict: 'pending' })
    const saved = JSON.parse(preferenceStateStorage.getItem('farm-prefs') as string)
    expect(saved.state.byUserId['user-a'].lastZoneIdByHouse).toEqual({ 'house-1': 'zone-1' })
    expect(saved.state.byUserId['user-a'].alerts).toBeUndefined()
  })
})
