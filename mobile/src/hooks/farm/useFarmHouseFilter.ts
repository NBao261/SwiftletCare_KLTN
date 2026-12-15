import { useState } from 'react'
import type { FarmHouseFilterBarProps } from '@/components/farm/FarmHouseFilterBar'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { t } from '@/utils/i18n.utils'

interface FarmHouseFilterOptions {
  // Farm của link mở màn
  farmId?: string
  // Có dòng "Tất cả trang trại" và mở sẵn ở đó khi link không chỉ farm nào; không thì luôn xem một farm
  allowsAllFarms?: boolean
}

// Hàng lọc Trang trại ▾ · Nhà ▾ của các màn danh sách của chuyên gia (phiếu công việc, bảo trì, khuyến nghị), như bộ lọc phạm vi của
// web: nhà là tuỳ chọn. Trả phạm vi gửi backend, tên nhà của từng dòng và props của FarmHouseFilterBar
export function useFarmHouseFilter({ farmId, allowsAllFarms = false }: FarmHouseFilterOptions) {
  // undefined là farm xem gần nhất, null là tất cả trang trại
  const [pickedFarmId, setPickedFarmId] = useState<string | null | undefined>(farmId || (allowsAllFarms ? null : undefined))
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const farmQuery = useCurrentFarm(pickedFarmId ?? undefined)
  // Chỉ một farm thì "tất cả trang trại" chính là farm đó
  const isAllFarms = pickedFarmId === null && farmQuery.hasMultipleFarms
  const farm = isAllFarms ? null : farmQuery.farm
  const { rememberFarm } = useRememberFarmChoice()
  const houses = useOrderedHouses(farm?._id ?? '').houses
  const house = houses.find(item => item._id === pickedHouseId) ?? null
  const allHouses = useAllHouses().houses
  const farmNameById = new Map(farmQuery.farms.map(item => [item._id, item.name]))
  // Đang xem tất cả trang trại thì tên nhà kèm tên farm, vì hai farm có thể có nhà trùng tên
  const houseNameById = new Map(
    allHouses.map(item => [item._id, isAllFarms ? `${farmNameById.get(item.farm_id) ?? '_'} · ${item.name}` : item.name]),
  )

  const selectFarm = (nextFarmId: string | null) => {
    setPickedHouseId(null)
    setPickedFarmId(nextFarmId)
    if (nextFarmId) rememberFarm(nextFarmId)
  }

  const filterBarProps: FarmHouseFilterBarProps = {
    farms: farmQuery.farms,
    farm,
    onSelectFarm: selectFarm,
    houses,
    house,
    onSelectHouse: setPickedHouseId,
    allHouses: { label: t('Tất cả nhà'), onSelect: () => setPickedHouseId(null) },
    allFarms:
      allowsAllFarms && farmQuery.hasMultipleFarms
        ? { label: t('Tất cả trang trại'), onSelect: () => selectFarm(null) }
        : undefined,
  }

  return {
    farmQuery,
    farm,
    house,
    hasFarm: farmQuery.farms.length > 0,
    scope: house ? { houseId: house._id } : farm ? { farmId: farm._id } : {},
    getHouseName: (id: string) => houseNameById.get(id) ?? '_',
    filterBarProps,
  }
}
