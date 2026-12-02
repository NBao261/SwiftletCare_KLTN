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
    useFarmPrefsStore.setState({ byUserId: {}, autoOpenedFarmIds: [] })
  })

  it('lưu riêng theo tài khoản', () => {
    const { setLastHouse, togglePinnedHouse } = useFarmPrefsStore.getState()
    setLastHouse('user-a', 'farm-1', 'house-2')
    togglePinnedHouse('user-a', 'house-2')
    setLastHouse('user-b', 'farm-1', 'house-1')
    const { byUserId } = useFarmPrefsStore.getState()
    expect(byUserId['user-a'].lastHouseIdByFarm).toEqual({ 'farm-1': 'house-2' })
    expect(byUserId['user-a'].pinnedHouseIds).toEqual(['house-2'])
    expect(byUserId['user-b'].lastHouseIdByFarm).toEqual({ 'farm-1': 'house-1' })
  })

  it('tài khoản chưa lưu gì không làm đổi giá trị mặc định dùng chung', () => {
    useFarmPrefsStore.getState().setCameraCollapsed('user-a', true)
    expect(useFarmPrefsStore.getState().byUserId['user-a'].isCameraCollapsed).toBe(true)
    expect(EMPTY_FARM_PREFS.isCameraCollapsed).toBe(false)
  })

  it('bấm ghim lần nữa thì bỏ ghim', () => {
    const { togglePinnedHouse } = useFarmPrefsStore.getState()
    togglePinnedHouse('user-a', 'house-1')
    togglePinnedHouse('user-a', 'house-1')
    expect(useFarmPrefsStore.getState().byUserId['user-a'].pinnedHouseIds).toEqual([])
  })

  it('nhớ cách sắp thanh tỷ lệ về tổ của từng tài khoản', () => {
    useFarmPrefsStore.getState().setHomeReturnRateOrder('user-a', 'highest-first')
    const { byUserId } = useFarmPrefsStore.getState()
    expect(byUserId['user-a'].homeReturnRateOrder).toBe('highest-first')
    expect(byUserId['user-b']).toBeUndefined()
  })

  it('mỗi farm chỉ đánh dấu đã tự mở một lần', () => {
    const { markAutoOpened } = useFarmPrefsStore.getState()
    markAutoOpened('farm-1')
    markAutoOpened('farm-1')
    expect(useFarmPrefsStore.getState().autoOpenedFarmIds).toEqual(['farm-1'])
  })
})

describe('migrateFarmPrefs', () => {
  it('bản cũ: giữ mọi lựa chọn, bỏ bộ lọc tab Cảnh báo đã lưu (từ bản 5 không lưu nữa); cũ hơn bản 2 thì bỏ hết', () => {
    const migrated = migrateFarmPrefs(
      {
        byUserId: {
          'user-1': {
            ...EMPTY_FARM_PREFS,
            pinnedHouseIds: ['house-1'],
            alerts: { farmId: 'farm-1', houseId: 'house-1', verdict: 'pending' },
          },
        },
      },
      4,
    )
    const prefs = migrated.byUserId['user-1']
    expect(prefs?.pinnedHouseIds).toEqual(['house-1'])
    expect(prefs?.alerts).toBeUndefined()
    expect(migrateFarmPrefs({ byUserId: { 'user-1': EMPTY_FARM_PREFS } }, 1)).toEqual({ byUserId: {} })
  })
})

describe('lưu xuống máy', () => {
  it('bộ lọc tab Cảnh báo chỉ giữ trong phiên, không ghi xuống máy; lựa chọn khác vẫn lưu', () => {
    const { setAlertsPrefs, togglePinnedHouse } = useFarmPrefsStore.getState()
    togglePinnedHouse('user-a', 'house-1')
    setAlertsPrefs('user-a', { verdict: 'pending' })
    expect(useFarmPrefsStore.getState().byUserId['user-a'].alerts).toEqual({ verdict: 'pending' })
    const saved = JSON.parse(preferenceStateStorage.getItem('farm-prefs') as string)
    expect(saved.state.byUserId['user-a'].pinnedHouseIds).toEqual(['house-1'])
    expect(saved.state.byUserId['user-a'].alerts).toBeUndefined()
  })
})
