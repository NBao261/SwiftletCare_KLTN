import { useHouses } from '@/hooks/farm/useHouses'
import { usePinnedHouseIds } from '@/hooks/farm/usePinnedHouseIds'
import { sortPinnedFirst } from '@/utils/houseOrder.utils'

// Nhà yến của một Farm như web: thứ tự backend trả, nhà đã ghim (lưu ở backend theo tài khoản) lên đầu
export function useOrderedHouses(farmId: string) {
  const housesQuery = useHouses(farmId)
  const pinnedHouseIds = usePinnedHouseIds()

  return {
    houses: sortPinnedFirst(housesQuery.data?.data ?? [], pinnedHouseIds),
    isLoading: housesQuery.isLoading,
    isError: housesQuery.isError,
  }
}
