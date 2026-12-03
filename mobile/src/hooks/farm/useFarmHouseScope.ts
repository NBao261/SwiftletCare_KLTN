import { useEffect, useState } from 'react'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { resolveEntryHouseId } from '@/utils/houseOrder.utils'

// Phạm vi của hàng lọc Trang trại ▾ · Nhà ▾ ở màn Sức khoẻ và báo cáo, màn Thu hoạch (và hai thẻ mở chúng ở Trang chủ): farm đang
// xem (nhớ chung với tab Trang trại), rồi nhà xem gần nhất của farm đó, chưa xem thì nhà đầu (nhà ghim lên đầu). Chọn ở đây thì tab
// Trang trại và màn nhà cũng mở đúng farm, nhà này.
// linkedHouseId: nhà của link mở màn (thông báo, Phân tích, lời nhắc mùa vụ) — được chọn như người dùng tự chọn, một lần mỗi link;
// isLoading còn true tới khi đã chuyển sang nhà đó, để màn không mở nhà cũ rồi mới đổi
export function useFarmHouseScope(linkedHouseId?: string) {
  const { prefs } = useFarmPrefs()
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const housesQuery = useOrderedHouses(farm?._id ?? '')
  const houses = housesQuery.houses
  const houseId = farm ? resolveEntryHouseId(houses, prefs.lastHouseIdByFarm[farm._id]) : null
  const house = houses.find(item => item._id === houseId) ?? null
  const { rememberFarm, rememberHouse } = useRememberFarmChoice()
  // Nhà của link nằm ở farm nào thì phải tìm trong mọi farm; key trùng useHouses nên dùng lại cache
  const allHouses = useAllHouses()
  const [handledLinkId, setHandledLinkId] = useState<string | undefined>(undefined)
  const linkedHouse = linkedHouseId ? allHouses.houses.find(item => item._id === linkedHouseId) : undefined
  const needsLink = Boolean(linkedHouseId) && linkedHouseId !== handledLinkId && !allHouses.isLoading
  // Nhà không còn hoặc người dùng không còn quyền xem thì giữ phạm vi đang có; còn lại đã xong khi lựa chọn đã nhớ đúng nhà của link
  const isLinkApplied =
    !linkedHouse ||
    (prefs.currentFarmId === linkedHouse.farm_id && prefs.lastHouseIdByFarm[linkedHouse.farm_id] === linkedHouse._id)
  // Đánh dấu ngay lúc render (state của chính hook, không qua effect) để người dùng đổi nhà sau đó không bị kéo về nhà của link
  if (needsLink && isLinkApplied) setHandledLinkId(linkedHouseId)
  const isLinkPending = Boolean(linkedHouseId) && linkedHouseId !== handledLinkId

  useEffect(() => {
    if (needsLink && linkedHouse && !isLinkApplied) rememberHouse(linkedHouse)
  }, [needsLink, linkedHouse, isLinkApplied, rememberHouse])

  return {
    farms: farmQuery.farms,
    farm,
    houses,
    house,
    isLoading: farmQuery.isLoading || (Boolean(farm) && housesQuery.isLoading) || isLinkPending,
    isError: farmQuery.isError || housesQuery.isError,
    selectFarm: rememberFarm,
    selectHouse: (nextHouseId: string) => {
      const next = houses.find(item => item._id === nextHouseId)
      if (next) rememberHouse(next)
    },
  }
}
