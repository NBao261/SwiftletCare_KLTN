import { useState } from 'react'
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
import type { AnalyticsRange } from '@/types'
import type { BirdPeriod } from '@/utils/analytics.utils'
import { canPerform } from '@/utils/permission.utils'
import type { SensorMetric } from '@/utils/threshold.utils'

const TABS: readonly AnalyticsTab[] = ['verdicts', 'birds', 'env', 'control', 'harvest']
const METRICS: readonly SensorMetric[] = ['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound']
// 1 giờ, 6 giờ chỉ có ở tab Môi trường (đặc tả §3.1)
const SHORT_RANGES: readonly AnalyticsRange[] = ['1h', '6h']

// Tham số route của màn Phân tích: mở thẳng từ màn Farm, Trang chủ, thông báo báo cáo
export interface AnalyticsParams {
  houseId?: string
  zoneId?: string
  tab?: string
  metric?: string
  reportId?: string
}

// Phạm vi đang xem ở màn Phân tích, dùng chung mọi tab: nhà, tầng (null = tất cả), khoảng, tab, chỉ số.
// Thứ tự lấy: tham số route → lựa chọn đã nhớ → mặc định. Đổi gì cũng nhớ lại và ghi vào route
export function useExpertAnalyticsScope() {
  const user = useAuthStore(state => state.user)
  // Tab Kiểm chứng (tỷ lệ cảnh báo đúng theo loại) là tab đầu của chuyên gia
  const isExpert = canPerform(user, 'viewExpertQueue')
  const params = useLocalSearchParams<AnalyticsParams & Record<string, string>>()
  const { userId, prefs } = useFarmPrefs()
  const pinnedHouseIds = usePinnedHouseIds()
  // So sánh các tầng chỉ giữ trong lúc mở màn (không lưu vào lựa chọn đã nhớ)
  const [isCompareOn, setIsCompareOn] = useState(false)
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

  // Tầng: tham số → đã nhớ ở Phân tích (null = tất cả) → tầng xem gần nhất ở tab Farm → tầng đầu
  const rememberedZone = prefs.analyticsZoneIdByHouse?.[houseId]
  const requestedZone = zones.find(zone => zone._id === params.zoneId)
  let selectedZoneId: string | null
  if (requestedZone) selectedZoneId = requestedZone._id
  else if (rememberedZone === null && zones.length > 1) selectedZoneId = null
  else
    selectedZoneId =
      zones.find(zone => zone._id === rememberedZone)?._id ??
      zones.find(zone => zone._id === prefs.lastZoneIdByHouse[houseId])?._id ??
      zones[0]?._id ??
      null
  // Tầng dùng cho khối chỉ một tầng (Điều khiển, Báo cáo) khi đang chọn "Tất cả khu vực"
  const focusZone = zones.find(zone => zone._id === selectedZoneId) ?? zones[0] ?? null

  const remembered = prefs.analytics ?? {}
  const defaultTab: AnalyticsTab = isExpert ? 'verdicts' : 'birds'
  // Lựa chọn đã nhớ từ bản cũ có thể là 'reports' (tab Báo cáo cũ): giá trị không còn là tab thì về mặc định
  const requestedTab: AnalyticsTab =
    TABS.find(item => item === params.tab) ?? TABS.find(item => item === remembered.tab) ?? defaultTab
  // Tab Kiểm chứng chỉ cho chuyên gia; role khác về tab Đàn chim
  const isHiddenTab = requestedTab === 'verdicts' && !isExpert
  const tab: AnalyticsTab = isHiddenTab ? 'birds' : requestedTab
  const metric: SensorMetric = METRICS.find(item => item === params.metric) ?? remembered.metric ?? 'temperature'
  const storedRange: AnalyticsRange = remembered.range ?? '7d'
  // Khoảng ngắn chỉ hợp lệ ở tab Môi trường; tab khác dùng 24 giờ
  const range: AnalyticsRange = tab !== 'env' && SHORT_RANGES.includes(storedRange) ? '24h' : storedRange
  const compareZones = selectedZoneId === null || isCompareOn
  const birdPeriod: BirdPeriod = remembered.birdPeriod ?? 'day'

  const remember = (change: Partial<AnalyticsPrefs>) => {
    if (userId) setAnalyticsPrefs(userId, change)
  }

  return {
    farm,
    houses,
    house,
    zones,
    selectedZoneId,
    focusZone,
    tab,
    metric,
    range,
    storedRange,
    compareZones,
    birdPeriod,
    reportId: params.reportId,
    // Bộ chọn nhà gắn với farm như tab Trang trại: nhà của mọi farm, farm tạo trước đứng đầu, nhà ghim lên đầu trong farm
    houseChoices: orderHousesByFarm(farmQuery.farms, allHouses.houses, pinnedHouseIds),
    hasMultipleFarms: farmQuery.hasMultipleFarms,
    farms: farmQuery.farms,
    isLoading: farmQuery.isLoading || housesQuery.isLoading || zonesQuery.isLoading,
    isError: farmQuery.isError || housesQuery.isError || zonesQuery.isError,
    // Đổi nhà ở đây (kể cả nhà của farm khác) thì tab Farm cũng mở farm và nhà này
    selectHouse: (nextHouseId: string) => {
      const nextHouse = allHouses.houses.find(item => item._id === nextHouseId)
      if (userId && nextHouse) {
        setLastHouse(userId, nextHouse.farm_id, nextHouseId)
        setCurrentFarm(userId, nextHouse.farm_id)
      }
      router.setParams({ houseId: nextHouseId, zoneId: '' })
    },
    selectZone: (zoneId: string | null) => {
      if (userId && houseId) setAnalyticsZone(userId, houseId, zoneId)
      router.setParams({ zoneId: zoneId ?? '' })
    },
    selectTab: (nextTab: AnalyticsTab) => {
      remember({ tab: nextTab })
      router.setParams({ tab: nextTab })
    },
    selectMetric: (nextMetric: SensorMetric) => {
      remember({ metric: nextMetric })
      router.setParams({ metric: nextMetric })
    },
    selectRange: (nextRange: AnalyticsRange) => remember({ range: nextRange }),
    setCompareZones: setIsCompareOn,
    selectBirdPeriod: (period: BirdPeriod) => remember({ birdPeriod: period }),
  }
}

export type ExpertAnalyticsScope = ReturnType<typeof useExpertAnalyticsScope>
