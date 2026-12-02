import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { resolveEntryHouseId } from '@/utils/houseOrder.utils'

// Phạm vi của hàng lọc Trang trại · Nhà ở Trang chủ: farm đang xem (nhớ chung với tab Trang trại), rồi nhà xem gần nhất của farm đó,
// chưa xem thì nhà đầu (nhà ghim lên đầu). Chọn ở đây thì tab Trang trại và màn nhà cũng mở đúng farm, nhà này
export function useHomeScope() {
  const { prefs } = useFarmPrefs()
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const housesQuery = useOrderedHouses(farm?._id ?? '')
  const houses = housesQuery.houses
  const houseId = farm ? resolveEntryHouseId(houses, prefs.lastHouseIdByFarm[farm._id]) : null
  const house = houses.find(item => item._id === houseId) ?? null
  const { rememberFarm, rememberHouse } = useRememberFarmChoice()

  return {
    farms: farmQuery.farms,
    farm,
    houses,
    house,
    isLoading: farmQuery.isLoading || (Boolean(farm) && housesQuery.isLoading),
    isError: farmQuery.isError || housesQuery.isError,
    selectFarm: rememberFarm,
    selectHouse: (nextHouseId: string) => {
      const next = houses.find(item => item._id === nextHouseId)
      if (next) rememberHouse(next)
    },
  }
}
