import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { preferenceStateStorage } from '@/services/storage/preferenceStorage'
import type { AlertType, AnalyticsRange, ComparisonSortKey, SortOrder } from '@/types'
import type { VerdictFilter } from '@/utils/alertList.utils'
import type { BirdPeriod } from '@/utils/analytics.utils'
import type { AnalyticsGroup, AnalyticsSection } from '@/utils/analyticsSection.utils'
import type { ComparisonPeriod } from '@/utils/houseComparison.utils'
import type { ReturnRateOrder } from '@/utils/returnRate.utils'
import type { SeverityLevel } from '@/utils/severity.utils'
import type { SensorMetric } from '@/utils/threshold.utils'

// Lựa chọn của người dùng ở tab Farm, lưu trên máy (file JSON, services/storage/preferenceStorage) theo từng tài khoản.
// Để ở Zustand chứ không ở React Query: đây không phải dữ liệu server (backend không có API ghim nhà, nhà xem gần
// nhất, nhà đã ghim…), cả Màn A, Màn B và hàm thường đều đọc chung, và phải còn sau khi tắt app
export type CellularAutoplay = 'allow' | 'deny'

// Mục đang mở ở màn Phân tích (mục con của một trong ba nhóm, utils/analyticsSection.utils)
export type AnalyticsTab = AnalyticsSection

// Bộ lọc tab Cảnh báo, nhớ khi tắt app (đặc tả Trang Cảnh báo §8). Phạm vi riêng của tab, không theo tab Farm:
// farmId null là mọi farm, houseId null là mọi nhà của farm đang chọn, zoneId null là mọi tầng — chưa chọn gì là tất cả
export interface AlertsPrefs {
  segment: 'active' | 'resolved'
  farmId: string | null
  houseId: string | null
  zoneId: string | null
  severity: SeverityLevel | null
  type: AlertType | null
  verdict: VerdictFilter | null
}

// Lựa chọn ở màn Phân tích, nhớ khi tắt app (đặc tả Menu Phân tích §8)
export interface AnalyticsPrefs {
  tab: AnalyticsTab
  range: AnalyticsRange
  metric: SensorMetric
  // Mục xem lần trước của từng nhóm: chạm lại nhóm thì mở đúng mục đó
  sectionByGroup: Partial<Record<AnalyticsGroup, AnalyticsSection>>
  birdPeriod: BirdPeriod
  // Tab So sánh nhà: kỳ và cách sắp
  comparisonPeriod: ComparisonPeriod
  comparisonSort: ComparisonSortKey
  comparisonOrder: SortOrder
}

export interface FarmPrefs {
  currentFarmId?: string
  lastHouseIdByFarm: Record<string, string>
  // Nhà đã ghim lên đầu danh sách, chung mọi farm — như web (pinnedHouseStore)
  pinnedHouseIds: string[]
  lastZoneIdByHouse: Record<string, string>
  isCameraCollapsed: boolean
  // Tự phát camera khi dùng dữ liệu di động; chưa chọn thì hỏi một lần
  cellularAutoplay?: CellularAutoplay
  // Màn Phân tích; nhà dùng chung lastHouseIdByFarm với tab Farm
  analytics?: Partial<AnalyticsPrefs>
  // Zone đang xem ở Phân tích theo nhà (null cũ là "Tất cả khu vực", nay đọc như chưa chọn)
  analyticsZoneIdByHouse?: Record<string, string | null>
  alerts?: Partial<AlertsPrefs>
  // Thanh tỷ lệ về tổ ở Trang chủ: thấy nhà thấp nhất hay cao nhất trước; chưa chọn thì thấp nhất trước
  homeReturnRateOrder?: ReturnRateOrder
}

// Giá trị mặc định dùng chung, đông cứng để selector trả về cùng một object khi chưa có gì
export const EMPTY_FARM_PREFS: Readonly<FarmPrefs> = Object.freeze({
  lastHouseIdByFarm: {},
  pinnedHouseIds: [],
  lastZoneIdByHouse: {},
  isCameraCollapsed: false,
})

interface FarmPrefsState {
  byUserId: Record<string, FarmPrefs>
  // Farm đã tự mở nhà xem gần nhất trong phiên này — chỉ giữ trong bộ nhớ, không lưu xuống máy
  autoOpenedFarmIds: string[]
  setCurrentFarm: (userId: string, farmId: string) => void
  setLastHouse: (userId: string, farmId: string, houseId: string) => void
  togglePinnedHouse: (userId: string, houseId: string) => void
  setLastZone: (userId: string, houseId: string, zoneId: string) => void
  setCameraCollapsed: (userId: string, isCollapsed: boolean) => void
  setCellularAutoplay: (userId: string, choice: CellularAutoplay) => void
  setAnalyticsPrefs: (userId: string, change: Partial<AnalyticsPrefs>) => void
  setAnalyticsZone: (userId: string, houseId: string, zoneId: string | null) => void
  setAlertsPrefs: (userId: string, change: Partial<AlertsPrefs>) => void
  setHomeReturnRateOrder: (userId: string, order: ReturnRateOrder) => void
  markAutoOpened: (farmId: string) => void
}

// Sửa lựa chọn của một tài khoản, giữ nguyên các tài khoản khác
function updatePrefs(
  state: FarmPrefsState,
  userId: string,
  change: (prefs: FarmPrefs) => Partial<FarmPrefs>,
): Pick<FarmPrefsState, 'byUserId'> {
  const current = state.byUserId[userId] ?? EMPTY_FARM_PREFS
  return { byUserId: { ...state.byUserId, [userId]: { ...current, ...change(current) } } }
}

// Bộ lọc tab Cảnh báo đọc từ bản cũ: chưa có farmId (trước bản 3) thì nhà/tầng đã nhớ thuộc phạm vi cũ (nhà xem gần nhất của
// tab Farm), đưa về "tất cả" thay vì đoán farm; trước bản 4 thì bỏ cấp đã nhớ vì P1…P3 cũ gộp hai mức, nay mỗi mức một cấp
function migrateAlertsPrefs(alerts: Partial<AlertsPrefs>, version: number): Partial<AlertsPrefs> {
  const scope = alerts.farmId === undefined ? { houseId: null, zoneId: null } : {}
  return { ...alerts, ...scope, ...(version < 4 ? { severity: null } : {}) }
}

// Đọc dữ liệu đã lưu của bản cũ. Trước bản 2 (thứ tự nhà tự sắp) thì bỏ hết; từ bản 2 giữ mọi lựa chọn, riêng bộ lọc tab Cảnh
// báo sửa theo migrateAlertsPrefs
export function migrateFarmPrefs(persistedState: unknown, version: number): Pick<FarmPrefsState, 'byUserId'> {
  const byUserId = (persistedState as { byUserId?: unknown } | null)?.byUserId
  if (version < 2 || typeof byUserId !== 'object' || byUserId === null) return { byUserId: {} }
  const migrated: Record<string, FarmPrefs> = {}
  for (const [userId, prefs] of Object.entries(byUserId as Record<string, FarmPrefs>)) {
    migrated[userId] = prefs.alerts ? { ...prefs, alerts: migrateAlertsPrefs(prefs.alerts, version) } : prefs
  }
  return { byUserId: migrated }
}

export const useFarmPrefsStore = create<FarmPrefsState>()(
  persist(
    set => ({
      byUserId: {},
      autoOpenedFarmIds: [],
      setCurrentFarm: (userId, farmId) => set(state => updatePrefs(state, userId, () => ({ currentFarmId: farmId }))),
      setLastHouse: (userId, farmId, houseId) =>
        set(state =>
          updatePrefs(state, userId, prefs => ({ lastHouseIdByFarm: { ...prefs.lastHouseIdByFarm, [farmId]: houseId } })),
        ),
      togglePinnedHouse: (userId, houseId) =>
        set(state =>
          updatePrefs(state, userId, prefs => ({
            pinnedHouseIds: prefs.pinnedHouseIds.includes(houseId)
              ? prefs.pinnedHouseIds.filter(id => id !== houseId)
              : [...prefs.pinnedHouseIds, houseId],
          })),
        ),
      setLastZone: (userId, houseId, zoneId) =>
        set(state =>
          updatePrefs(state, userId, prefs => ({ lastZoneIdByHouse: { ...prefs.lastZoneIdByHouse, [houseId]: zoneId } })),
        ),
      setCameraCollapsed: (userId, isCollapsed) =>
        set(state => updatePrefs(state, userId, () => ({ isCameraCollapsed: isCollapsed }))),
      setCellularAutoplay: (userId, choice) =>
        set(state => updatePrefs(state, userId, () => ({ cellularAutoplay: choice }))),
      setAnalyticsPrefs: (userId, change) =>
        set(state => updatePrefs(state, userId, prefs => ({ analytics: { ...prefs.analytics, ...change } }))),
      setAnalyticsZone: (userId, houseId, zoneId) =>
        set(state =>
          updatePrefs(state, userId, prefs => ({
            analyticsZoneIdByHouse: { ...prefs.analyticsZoneIdByHouse, [houseId]: zoneId },
          })),
        ),
      setAlertsPrefs: (userId, change) =>
        set(state => updatePrefs(state, userId, prefs => ({ alerts: { ...prefs.alerts, ...change } }))),
      setHomeReturnRateOrder: (userId, order) =>
        set(state => updatePrefs(state, userId, () => ({ homeReturnRateOrder: order }))),
      markAutoOpened: farmId =>
        set(state =>
          state.autoOpenedFarmIds.includes(farmId) ? state : { autoOpenedFarmIds: [...state.autoOpenedFarmIds, farmId] },
        ),
    }),
    {
      name: 'farm-prefs',
      // Bản 2: bỏ thứ tự nhà tự sắp (↑↓), thay bằng nhà ghim như web. Bản 3: tab Cảnh báo có farmId riêng. Bản 4: bốn cấp cảnh
      // báo như web (M-16), bỏ cấp đã nhớ theo cách gộp cũ
      version: 4,
      migrate: (persistedState, version) => migrateFarmPrefs(persistedState, version),
      storage: createJSONStorage(() => preferenceStateStorage),
      // Chỉ lưu lựa chọn theo tài khoản; danh sách farm đã tự mở là của phiên hiện tại
      partialize: state => ({ byUserId: state.byUserId }),
    },
  ),
)
