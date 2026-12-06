import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { preferenceStateStorage } from '@/services/storage/preferenceStorage'
import type { AlertType, AnalyticsRange, ComparisonSortKey, SortOrder } from '@/types'
import type { AlertStatusTab, VerdictFilter } from '@/utils/alertList.utils'
import type { BirdPeriod } from '@/utils/analytics.utils'
import type { AnalyticsGroup, AnalyticsSection } from '@/utils/analyticsSection.utils'
import type { ComparisonPeriod } from '@/utils/houseComparison.utils'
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
  // Tab trạng thái; bản cũ lưu 'active' / 'resolved', đọc qua parseAlertStatusTab
  segment: AlertStatusTab | 'active' | 'resolved'
  farmId: string | null
  houseId: string | null
  zoneId: string | null
  severity: SeverityLevel | null
  type: AlertType | null
  verdict: VerdictFilter | null
}

// Lựa chọn ở màn Phân tích; tắt app vẫn nhớ khoảng, chỉ số, kỳ, cách sắp — tab và mục đang xem chỉ giữ trong lúc mở app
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
  lastZoneIdByHouse: Record<string, string>
  isCameraCollapsed: boolean
  // Tự phát camera khi dùng dữ liệu di động; chưa chọn thì hỏi một lần
  cellularAutoplay?: CellularAutoplay
  // Màn Phân tích; nhà dùng chung lastHouseIdByFarm với tab Farm
  analytics?: Partial<AnalyticsPrefs>
  // Zone đang xem ở Phân tích theo nhà (null cũ là "Tất cả khu vực", nay đọc như chưa chọn)
  analyticsZoneIdByHouse?: Record<string, string | null>
  alerts?: Partial<AlertsPrefs>
}

// Giá trị mặc định dùng chung, đông cứng để selector trả về cùng một object khi chưa có gì
export const EMPTY_FARM_PREFS: Readonly<FarmPrefs> = Object.freeze({
  lastHouseIdByFarm: {},
  lastZoneIdByHouse: {},
  isCameraCollapsed: false,
})

interface FarmPrefsState {
  byUserId: Record<string, FarmPrefs>
  setCurrentFarm: (userId: string, farmId: string) => void
  setLastHouse: (userId: string, farmId: string, houseId: string) => void
  setLastZone: (userId: string, houseId: string, zoneId: string) => void
  setCameraCollapsed: (userId: string, isCollapsed: boolean) => void
  setCellularAutoplay: (userId: string, choice: CellularAutoplay) => void
  setAnalyticsPrefs: (userId: string, change: Partial<AnalyticsPrefs>) => void
  setAnalyticsZone: (userId: string, houseId: string, zoneId: string | null) => void
  setAlertsPrefs: (userId: string, change: Partial<AlertsPrefs>) => void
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

// Lựa chọn của một tài khoản để lưu xuống máy: bỏ bộ lọc tab Cảnh báo — bộ lọc chỉ giữ trong lúc mở app, tắt app mở lại là về "tất cả"
// (user, 02/12/2026); bỏ cả tab và mục đang xem ở Phân tích — mở lại app là về tab đầu như mọi hàng tab (user, 06/12/2026)
function withoutSessionPrefs(prefs: FarmPrefs): FarmPrefs {
  const saved = { ...prefs }
  delete saved.alerts
  if (saved.analytics) {
    const analytics = { ...saved.analytics }
    delete analytics.tab
    delete analytics.sectionByGroup
    saved.analytics = analytics
  }
  return saved
}

// Đọc dữ liệu đã lưu của bản cũ. Trước bản 2 (thứ tự nhà tự sắp) thì bỏ hết; từ bản 2 giữ mọi lựa chọn, trừ bộ lọc tab Cảnh báo
// (từ bản 5 không còn lưu), tab, mục đang xem ở Phân tích (từ bản 6) và nhà ghim lưu trên máy — từ bản 7 ghim nằm ở backend theo tài
// khoản (GET /farms/houses/pinned, chung web); ghim cũ trên máy không chuyển lên, bỏ khỏi file lưu (Breaking Changes của PR)
export function migrateFarmPrefs(persistedState: unknown, version: number): Pick<FarmPrefsState, 'byUserId'> {
  const byUserId = (persistedState as { byUserId?: unknown } | null)?.byUserId
  if (version < 2 || typeof byUserId !== 'object' || byUserId === null) return { byUserId: {} }
  const migrated: Record<string, FarmPrefs> = {}
  for (const [userId, prefs] of Object.entries(byUserId as Record<string, FarmPrefs & { pinnedHouseIds?: unknown }>)) {
    const current = { ...prefs }
    delete current.pinnedHouseIds
    migrated[userId] = withoutSessionPrefs(current)
  }
  return { byUserId: migrated }
}

export const useFarmPrefsStore = create<FarmPrefsState>()(
  persist(
    set => ({
      byUserId: {},
      setCurrentFarm: (userId, farmId) => set(state => updatePrefs(state, userId, () => ({ currentFarmId: farmId }))),
      setLastHouse: (userId, farmId, houseId) =>
        set(state =>
          updatePrefs(state, userId, prefs => ({ lastHouseIdByFarm: { ...prefs.lastHouseIdByFarm, [farmId]: houseId } })),
        ),
      setLastZone: (userId, houseId, zoneId) =>
        set(state =>
          updatePrefs(state, userId, prefs => ({ lastZoneIdByHouse: { ...prefs.lastZoneIdByHouse, [houseId]: zoneId } })),
        ),
      setCameraCollapsed: (userId, isCollapsed) =>
        set(state => updatePrefs(state, userId, () => ({ isCameraCollapsed: isCollapsed }))),
      setCellularAutoplay: (userId, choice) => set(state => updatePrefs(state, userId, () => ({ cellularAutoplay: choice }))),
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
    }),
    {
      name: 'farm-prefs',
      // Bản 2: bỏ thứ tự nhà tự sắp (↑↓), thay bằng nhà ghim như web. Bản 3: tab Cảnh báo có farmId riêng. Bản 4: bốn cấp cảnh
      // báo như web (M-16), bỏ cấp đã nhớ theo cách gộp cũ. Bản 5: bộ lọc tab Cảnh báo không lưu nữa (user, 02/12/2026). Bản 6: tab,
      // mục đang xem ở Phân tích không lưu nữa, mở lại app là về tab đầu (user, 06/12/2026). Bản 7: bỏ nhà ghim lưu trên máy, ghim ở
      // backend theo tài khoản (review PR, 07/12/2026)
      version: 7,
      migrate: (persistedState, version) => migrateFarmPrefs(persistedState, version),
      storage: createJSONStorage(() => preferenceStateStorage),
      // Chỉ lưu lựa chọn theo tài khoản, trừ bộ lọc tab Cảnh báo và tab, mục đang xem ở Phân tích
      partialize: state => ({
        byUserId: Object.fromEntries(
          Object.entries(state.byUserId).map(([userId, prefs]) => [userId, withoutSessionPrefs(prefs)]),
        ),
      }),
    },
  ),
)
