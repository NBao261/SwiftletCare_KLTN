import { router, useLocalSearchParams } from 'expo-router'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { usePinnedHouseIds } from '@/hooks/farm/usePinnedHouseIds'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { orderHousesByFarm } from '@/utils/houseOrder.utils'
import { useAuthStore } from '@/stores/authStore'
import { useFarmPrefsStore, type AnalyticsPrefs, type AnalyticsTab } from '@/stores/farmPrefsStore'
import type { AnalyticsRange, ComparisonSortKey, SortOrder } from '@/types'
import type { BirdPeriod } from '@/utils/analytics.utils'
import {
  fitRangeToSection,
  getGroupEntrySection,
  getSectionGroup,
  getSectionRangeKind,
  isAnalyticsSection,
  isSectionVisible,
  type AnalyticsGroup,
  type SectionPermissions,
} from '@/utils/analyticsSection.utils'
import { COMPARISON_PERIODS, DEFAULT_COMPARISON_PERIOD, type ComparisonPeriod } from '@/utils/houseComparison.utils'
import { canPerform } from '@/utils/permission.utils'
import type { SensorMetric } from '@/utils/threshold.utils'

const METRICS: readonly SensorMetric[] = ['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound']

// Tham số route của màn Phân tích: mở thẳng từ màn Farm, Trang chủ, thông báo báo cáo
export interface AnalyticsParams {
  houseId?: string
  zoneId?: string
  tab?: string
  metric?: string
  reportId?: string
}

// Phạm vi đang xem ở màn Phân tích, dùng chung mọi mục: farm › nhà › Zone (như bộ lọc của web), nhóm và mục đang mở,
// khoảng, chỉ số. Thứ tự lấy: tham số route → lựa chọn đã nhớ → mặc định. Đổi gì cũng nhớ lại và ghi vào route
export function useAnalyticsScope() {
  const user = useAuthStore(state => state.user)
  const permissions: SectionPermissions = {
    // Kiểm chứng (tỷ lệ cảnh báo đúng theo loại) là mục mở đầu của chuyên gia
    isExpert: canPerform(user, 'viewExpertQueue'),
    canViewReports: canPerform(user, 'viewHealthReports'),
    // So sánh nhà (GET /farms/{id}/comparison): chủ trại và chuyên gia, kỹ thuật viên bị 403
    canCompareHouses: canPerform(user, 'viewFarmOverview'),
    canViewSuggestion: canPerform(user, 'viewControlSuggestion'),
  }
  const params = useLocalSearchParams<AnalyticsParams & Record<string, string>>()
  const { userId, prefs } = useFarmPrefs()
  const pinnedHouseIds = usePinnedHouseIds()
  const setAnalyticsPrefs = useFarmPrefsStore(state => state.setAnalyticsPrefs)
  const setAnalyticsZone = useFarmPrefsStore(state => state.setAnalyticsZone)
  const setLastHouse = useFarmPrefsStore(state => state.setLastHouse)
  const setCurrentFarm = useFarmPrefsStore(state => state.setCurrentFarm)
  const allHouses = useAllHouses()
  const requestedHouse = allHouses.houses.find(house => house._id === params.houseId)
  const farmQuery = useCurrentFarm(requestedHouse?.farm_id)
  const farm = farmQuery.farm
  const housesQuery = useOrderedHouses(farm?._id ?? '')
  const houses = housesQuery.houses
  const house =
    houses.find(item => item._id === params.houseId) ??
    houses.find(item => item._id === prefs.lastHouseIdByFarm[farm?._id ?? '']) ??
    houses[0] ??
    null
  const houseId = house?._id ?? ''
  const zonesQuery = useHouseZones(houseId)
  const zones = zonesQuery.data ?? []

  // Zone: tham số → đã nhớ ở Phân tích → Zone xem gần nhất ở tab Farm → Zone đầu; luôn một Zone như web
  const focusZone =
    zones.find(zone => zone._id === params.zoneId) ??
    zones.find(zone => zone._id === prefs.analyticsZoneIdByHouse?.[houseId]) ??
    zones.find(zone => zone._id === prefs.lastZoneIdByHouse[houseId]) ??
    zones[0] ??
    null

  const remembered = prefs.analytics ?? {}
  const defaultTab: AnalyticsTab = permissions.isExpert ? 'verdicts' : 'env'
  const requestedTab = [params.tab, remembered.tab].find(isAnalyticsSection) ?? defaultTab
  // Mục role này không được xem (Báo cáo, Kiểm chứng, So sánh nhà) thì về mục đầu của nhóm đó
  const tab: AnalyticsTab = isSectionVisible(requestedTab, permissions)
    ? requestedTab
    : getGroupEntrySection(getSectionGroup(requestedTab), permissions, undefined)
  const group: AnalyticsGroup = getSectionGroup(tab)
  const metric: SensorMetric = METRICS.find(item => item === params.metric) ?? remembered.metric ?? 'temperature'
  const storedRange: AnalyticsRange = remembered.range ?? '7d'
  // Mỗi mục có bộ khoảng riêng; khoảng đã lưu không có trong mục thì dùng khoảng gần nhất của mục
  const range: AnalyticsRange = fitRangeToSection(storedRange, getSectionRangeKind(tab))
  const birdPeriod: BirdPeriod = remembered.birdPeriod ?? 'day'
  const comparisonPeriod: ComparisonPeriod =
    COMPARISON_PERIODS.find(item => item === remembered.comparisonPeriod) ?? DEFAULT_COMPARISON_PERIOD
  const comparisonSort: ComparisonSortKey = remembered.comparisonSort ?? 'name'
  const comparisonOrder: SortOrder = remembered.comparisonOrder ?? 'asc'

  const remember = (change: Partial<AnalyticsPrefs>) => {
    if (userId) setAnalyticsPrefs(userId, change)
  }

  const houseChoices = orderHousesByFarm(farmQuery.farms, allHouses.houses, pinnedHouseIds)

  // Đổi nhà ở đây (kể cả nhà của farm khác) thì tab Farm cũng mở farm và nhà này
  const selectHouse = (nextHouseId: string) => {
    const nextHouse = allHouses.houses.find(item => item._id === nextHouseId)
    if (userId && nextHouse) {
      setLastHouse(userId, nextHouse.farm_id, nextHouseId)
      setCurrentFarm(userId, nextHouse.farm_id)
    }
    router.setParams({ houseId: nextHouseId, zoneId: '' })
  }

  // Đổi farm (So sánh nhà chỉ chọn farm, như web khoá ô nhà): mở nhà xem gần nhất của farm đó, không có thì nhà đầu
  // (nhà ghim lên đầu); farm chưa có nhà thì chỉ đổi farm
  const selectFarm = (nextFarmId: string) => {
    const farmHouses = houseChoices.filter(choice => choice.house.farm_id === nextFarmId)
    const nextHouse = farmHouses.find(choice => choice.house._id === prefs.lastHouseIdByFarm[nextFarmId]) ?? farmHouses[0]
    if (nextHouse) {
      selectHouse(nextHouse.house._id)
      return
    }
    if (userId) setCurrentFarm(userId, nextFarmId)
    router.setParams({ houseId: '', zoneId: '' })
  }

  const selectTab = (nextTab: AnalyticsTab) => {
    remember({ tab: nextTab, sectionByGroup: { ...remembered.sectionByGroup, [getSectionGroup(nextTab)]: nextTab } })
    router.setParams({ tab: nextTab })
  }

  return {
    farm,
    houses,
    house,
    zones,
    focusZone,
    permissions,
    group,
    tab,
    metric,
    range,
    birdPeriod,
    comparisonPeriod,
    comparisonSort,
    comparisonOrder,
    reportId: params.reportId,
    // Nhà để chọn, gắn với farm như tab Trang trại: farm tạo trước đứng đầu, nhà ghim lên đầu trong farm
    houseChoices,
    hasMultipleFarms: farmQuery.hasMultipleFarms,
    farms: farmQuery.farms,
    isLoading: farmQuery.isLoading || housesQuery.isLoading || zonesQuery.isLoading,
    isError: farmQuery.isError || housesQuery.isError || zonesQuery.isError,
    isZonesLoading: zonesQuery.isLoading,
    selectHouse,
    selectFarm,
    selectZone: (zoneId: string) => {
      if (userId && houseId) setAnalyticsZone(userId, houseId, zoneId)
      router.setParams({ zoneId })
    },
    selectTab,
    // Chạm một nhóm: mở mục xem lần trước của nhóm đó
    selectGroup: (nextGroup: AnalyticsGroup) =>
      selectTab(getGroupEntrySection(nextGroup, permissions, remembered.sectionByGroup?.[nextGroup])),
    selectMetric: (nextMetric: SensorMetric) => {
      remember({ metric: nextMetric })
      router.setParams({ metric: nextMetric })
    },
    selectRange: (nextRange: AnalyticsRange) => remember({ range: nextRange }),
    selectBirdPeriod: (period: BirdPeriod) => remember({ birdPeriod: period }),
    selectComparisonPeriod: (period: ComparisonPeriod) => remember({ comparisonPeriod: period }),
    setComparisonSort: (sort: ComparisonSortKey, order: SortOrder) => remember({ comparisonSort: sort, comparisonOrder: order }),
  }
}

export type AnalyticsScope = ReturnType<typeof useAnalyticsScope>
