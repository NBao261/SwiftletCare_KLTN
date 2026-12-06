import { router, useLocalSearchParams } from 'expo-router'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { usePinnedHouseIds } from '@/hooks/farm/usePinnedHouseIds'
import { useHouseZones } from '@/hooks/farm/useHouseZones'
import { useZonesOfHouses } from '@/hooks/farm/useZonesOfHouses'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useAuthStore } from '@/stores/authStore'
import { useFarmPrefsStore, type AlertsPrefs } from '@/stores/farmPrefsStore'
import { parseAlertStatusTab, resolveVerdictFilter, type AlertStatusTab } from '@/utils/alertList.utils'
import { orderHousesByFarm } from '@/utils/houseOrder.utils'
import { parseSeverityLevel, type SeverityLevel } from '@/utils/severity.utils'
import { canPerform } from '@/utils/permission.utils'

// Tham số route của tab Cảnh báo: mở từ chuông tab Farm, chuông chi tiết nhà, hàng cảnh báo tầng, thẻ nhà, ô thống kê
// Trang chủ. Nhà thắng farm; truyền chuỗi rỗng để xoá tham số cũ
export interface AlertsParams {
  farmId?: string
  houseId?: string
  zoneId?: string
  severity?: string
  // '1': mở cho mọi farm (chuông tab Farm khi đang xem "Tất cả trang trại")
  allFarms?: string
}

const ALL_PARAMS: (keyof AlertsParams)[] = ['farmId', 'houseId', 'zoneId', 'allFarms']

// Phạm vi và bộ lọc của tab Cảnh báo (đặc tả §2, §8): farm (null = mọi farm), nhà (null = mọi nhà), tầng, mức, loại,
// phán quyết, phần đang xem. Phạm vi riêng của tab, không theo farm/nhà đang xem ở tab Farm hay Phân tích; chưa chọn
// gì thì là tất cả. Thứ tự lấy: tham số route → lựa chọn trong phiên → tất cả. Mọi role mặc định là tất cả (user, 02/12/2026: chuyên
// gia không còn mặc định "Chờ quyết định"); lựa chọn chỉ giữ trong lúc mở app, tắt app mở lại là về tất cả (farmPrefsStore không lưu)
export function useAlertsScope() {
  const params = useLocalSearchParams<AlertsParams & Record<string, string>>()
  const user = useAuthStore(state => state.user)
  const { userId, prefs } = useFarmPrefs()
  const pinnedHouseIds = usePinnedHouseIds()
  const setAlertsPrefs = useFarmPrefsStore(state => state.setAlertsPrefs)
  const farmsQuery = useFarms()
  const farms = farmsQuery.data?.data ?? []
  const allHouses = useAllHouses()
  const remembered = prefs.alerts ?? {}
  const hasMultipleFarms = farms.length > 1
  // Không có danh sách farm nào để dùng; tải lại nền lỗi mà còn danh sách cũ thì vẫn xem tiếp được
  const isFarmsError = farmsQuery.isError && !farmsQuery.data

  const requestedHouse = allHouses.houses.find(house => house._id === params.houseId)
  const requestedFarm = farms.find(farm => farm._id === params.farmId)
  let farmId: string | null
  if (requestedHouse) farmId = requestedHouse.farm_id
  else if (requestedFarm) farmId = requestedFarm._id
  else if (params.allFarms === '1') farmId = null
  else farmId = farms.find(farm => farm._id === remembered.farmId)?._id ?? null
  // Chỉ có một farm thì "tất cả farm" chính là farm đó: cho chọn nhà luôn
  if (farmId === null && !hasMultipleFarms) farmId = farms[0]?._id ?? null
  const farm = farms.find(item => item._id === farmId) ?? null

  const housesQuery = useOrderedHouses(farmId ?? '')
  const houses = farmId ? housesQuery.houses : []
  let houseId: string | null
  if (requestedHouse) houseId = requestedHouse._id
  else if (requestedFarm || params.allFarms === '1') houseId = null
  else houseId = houses.find(house => house._id === remembered.houseId)?._id ?? null
  const house = houses.find(item => item._id === houseId) ?? null

  const zonesQuery = useHouseZones(house?._id ?? '')
  const zones = zonesQuery.data ?? []
  // Zone của mọi nhà trong phạm vi (một farm, hoặc mọi farm) cho bộ lọc Zone của trang kiểm chứng khi chưa chọn nhà, như "Tất cả Zone"
  // của web (user, 03/12/2026); dùng chung cache ['zones', houseId] với Trang chủ
  const scopeHouses = house ? [] : farmId ? houses : allHouses.houses
  const scopeZonesQuery = useZonesOfHouses(scopeHouses.map(item => item._id))
  const houseNameById = new Map(allHouses.houses.map(item => [item._id, item.name]))
  // Đang ở một nhà: tên tầng; chưa chọn nhà: "Nhà › Tầng" vì tên tầng các nhà trùng nhau
  const zoneChoices = house
    ? zones.map(zone => ({ id: zone._id, label: zone.name }))
    : scopeZonesQuery.zones.map(zone => ({ id: zone._id, label: `${houseNameById.get(zone.house_id) ?? '_'} › ${zone.name}` }))
  const zoneId =
    zoneChoices.find(zone => zone.id === params.zoneId)?.id ?? zoneChoices.find(zone => zone.id === remembered.zoneId)?.id ?? null
  // Giá trị đã nhớ từ bản cũ có thể là mức backend (CRITICAL…): đổi sang cấp, giá trị lạ thì bỏ
  const severity: SeverityLevel | null = parseSeverityLevel(params.severity) ?? parseSeverityLevel(remembered.severity)
  const isExpert = canPerform(user, 'viewExpertQueue')
  const chosenVerdict = remembered.verdict ?? null
  const type = remembered.type ?? null
  // Lựa chọn phán quyết vẫn được nhớ: bỏ lọc loại hoặc về loại suy luận thì áp lại
  const verdict = resolveVerdictFilter(type, chosenVerdict)

  // Đổi bộ lọc: nhớ lại và xoá tham số route tương ứng để lựa chọn mới không bị tham số cũ đè
  const remember = (change: Partial<AlertsPrefs>, clearParams: (keyof AlertsParams)[] = []) => {
    if (userId) setAlertsPrefs(userId, change)
    if (clearParams.length > 0) router.setParams(Object.fromEntries(clearParams.map(key => [key, ''])))
  }

  return {
    // null: mọi farm (chỉ khi thuộc từ 2 farm)
    farmId,
    farm,
    farms,
    hasMultipleFarms,
    houses,
    house,
    // Lựa chọn của bộ lọc Zone (tên tầng, hoặc "Nhà › Tầng" khi chưa chọn nhà)
    zoneChoices,
    // Nhà của mọi farm cho bảng chọn dùng chung với Phân tích (FarmHousePickerSheet): farm tạo trước đứng đầu, nhà ghim lên đầu
    houseChoices: orderHousesByFarm(farms, allHouses.houses, pinnedHouseIds),
    zones,
    zoneId,
    severity,
    type,
    verdict,
    // Tab trạng thái như web, mặc định Chưa xử lý
    statusTab: parseAlertStatusTab(remembered.segment),
    isExpert,
    // Danh sách farm đã tải (mới biết "tất cả" gồm những farm nào); mở bằng ?houseId thì chờ cả danh sách nhà, để lần gọi đầu
    // không lấy nhầm phạm vi đã nhớ khi cache còn lạnh
    isReady:
      !farmsQuery.isLoading &&
      !isFarmsError &&
      !(params.houseId && !requestedHouse && allHouses.isLoading) &&
      !(Boolean(farmId) && housesQuery.isLoading),
    isLoading: farmsQuery.isLoading || (Boolean(farmId) && housesQuery.isLoading),
    isError: farmsQuery.isError || housesQuery.isError,
    isFarmsError,
    retryFarms: farmsQuery.refetch,
    // Đổi farm thì về mọi nhà, mọi tầng của farm đó; null là mọi farm
    selectFarm: (nextFarmId: string | null) => remember({ farmId: nextFarmId, houseId: null, zoneId: null }, ALL_PARAMS),
    selectHouse: (nextHouseId: string | null) => remember({ farmId, houseId: nextHouseId, zoneId: null }, ALL_PARAMS),
    // Chọn ở bảng chọn dùng chung: farm (null = mọi farm) và nhà của farm đó (null = mọi nhà), có thể là farm khác farm đang xem
    selectPlace: (nextFarmId: string | null, nextHouseId: string | null) =>
      remember({ farmId: nextFarmId, houseId: nextHouseId, zoneId: null }, ALL_PARAMS),
    selectZone: (nextZoneId: string | null) => remember({ zoneId: nextZoneId }, ['zoneId']),
    // Chạm lại ô đang chọn thì bỏ lọc mức
    toggleSeverity: (next: SeverityLevel) => remember({ severity: severity === next ? null : next }, ['severity']),
    selectType: (next: AlertsPrefs['type']) => remember({ type: next }),
    selectVerdict: (next: AlertsPrefs['verdict']) => remember({ verdict: next }),
    selectStatusTab: (next: AlertStatusTab) => remember({ segment: next }),
    // Bỏ bộ lọc mức, loại, phán quyết như nút Xoá lọc của web; phạm vi trang trại, nhà, khu vực giữ nguyên
    clearFilters: () => remember({ severity: null, type: null, verdict: null }, ['severity']),
    // Trang kiểm chứng của chuyên gia: "Xoá lọc" bỏ khu vực, loại, mức nhưng giữ tab kết luận đang xem, như web
    clearSubFilters: () => remember({ zoneId: null, severity: null, type: null }, ['zoneId', 'severity']),
    // Nút ✕ ở hàng lọc của kỹ thuật viên: bỏ cả phạm vi nhà, khu vực lẫn mức, loại, phán quyết; giữ tab trạng thái đang xem
    clearAll: () =>
      remember({ farmId: null, houseId: null, zoneId: null, severity: null, type: null, verdict: null }, [
        ...ALL_PARAMS,
        'severity',
      ]),
  }
}

export type AlertsScope = ReturnType<typeof useAlertsScope>
