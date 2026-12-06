import { useState } from 'react'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { isInHouseScope } from '@/utils/expertActivity.utils'

// Hàng lọc Trang trại · Nhà của màn Hoạt động chuyên gia. Chuyên gia: farm đang xem như trước. Chủ trại: mặc định tất cả trang trại và
// tất cả nhà (user, 05/12/2026); đổi trang trại thì về tất cả nhà, chọn một nhà thì lọc luôn trang trại của nhà đó
export function useExpertActivityScope(isExpertView: boolean) {
  const farmQuery = useCurrentFarm()
  const farms = farmQuery.farms
  // Trang trại đang lọc; null là tất cả
  const [pickedFarmId, setPickedFarmId] = useState<string | null>(null)
  // Nhà đang lọc; null là tất cả nhà (của trang trại đang lọc, hoặc của mọi trang trại)
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(null)
  const pickedFarm = farms.find(item => item._id === pickedFarmId) ?? null
  const allHouses = useAllHouses().houses
  const houses = pickedFarm ? allHouses.filter(item => item.farm_id === pickedFarm._id) : allHouses
  const house = houses.find(item => item._id === pickedHouseId) ?? null
  const farmIds = isExpertView ? [] : pickedFarm ? [pickedFarm._id] : farms.map(item => item._id)
  const showsFarmName = !pickedFarm && farms.length > 1
  const directory = useZoneDirectory()

  // Nơi áp dụng: (trang trại ›) nhà › khu vực, tra tên từ danh sách đã tải; không có thì bỏ
  const getScopeText = (zoneId?: string | null, houseId?: string | null): string => {
    const zone = zoneId ? directory.zoneById.get(zoneId) : undefined
    const scopeHouse = directory.houseById.get(houseId ?? zone?.house_id ?? '')
    const farmName = showsFarmName && scopeHouse ? farms.find(item => item._id === scopeHouse.farm_id)?.name : undefined
    return [farmName, scopeHouse?.name, zone?.name].filter(Boolean).join(' › ')
  }
  // API duyệt và đề xuất không lọc được theo nhà: lọc trên danh sách đã tải đủ
  const isInHouse = (zoneId?: string | null, houseId?: string | null): boolean =>
    isInHouseScope(house?._id, houseId, zoneId ? directory.zoneById.get(zoneId)?.house_id : undefined)

  // null là tất cả trang trại
  const selectFarm = (nextFarmId: string | null) => {
    setPickedFarmId(nextFarmId)
    setPickedHouseId(null)
  }
  // null là tất cả nhà
  const selectHouse = (nextHouseId: string | null) => {
    setPickedHouseId(nextHouseId)
    const nextHouse = nextHouseId ? allHouses.find(item => item._id === nextHouseId) : undefined
    if (nextHouse) setPickedFarmId(nextHouse.farm_id)
  }

  return {
    farm: farmQuery.farm,
    farms,
    pickedFarm,
    houses,
    house,
    farmIds,
    showsFarmName,
    getScopeText,
    isInHouse,
    selectFarm,
    selectHouse,
  }
}
