import { useState } from 'react'
import { useLocalSearchParams } from 'expo-router'
import type { FarmHouseFilterBarProps } from '@/components/farm/FarmHouseFilterBar'
import { useDeviceInventory } from '@/hooks/device/useDeviceInventory'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { filterDevicesByZone } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'

// Phạm vi Trang trại › Nhà › Khu vực của màn Thiết bị (chủ trại, chuyên gia) và thiết bị trong phạm vi đó, như bộ lọc của trang Thiết
// bị web: có Tất cả trang trại, Tất cả nhà, Tất cả khu vực; chọn một khu vực thì còn bộ điều khiển của nó và camera của nhà. Mở từ
// một thiết bị (?deviceId) thì xem mọi farm cho thấy thiết bị đó; mở từ một nhà (?houseId) thì xem farm và nhà đó
export function useFarmDeviceScope(showsRemoved: boolean) {
  const params = useLocalSearchParams<{ houseId?: string; deviceId?: string }>()
  // Trang trại chọn trên hàng lọc: undefined là farm của link hay farm xem gần nhất, null là tất cả trang trại
  const [pickedFarmId, setPickedFarmId] = useState<string | null | undefined>(params.deviceId ? null : undefined)
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(params.deviceId ? null : params.houseId || null)
  const [pickedZoneId, setPickedZoneId] = useState<string | null>(null)
  const allHousesQuery = useAllHouses()
  // Nhà của link nằm ở farm nào thì tìm trong mọi farm (dùng chung cache nhà)
  const linkedFarmId =
    pickedFarmId === undefined ? allHousesQuery.houses.find(item => item._id === pickedHouseId)?.farm_id : undefined
  const farmQuery = useCurrentFarm(pickedFarmId ?? linkedFarmId)
  // Chỉ một farm thì "tất cả trang trại" chính là farm đó
  const isAllFarms = pickedFarmId === null && farmQuery.hasMultipleFarms
  const farm = isAllFarms ? null : farmQuery.farm
  const { rememberFarm } = useRememberFarmChoice()
  const farmHousesQuery = useOrderedHouses(farm?._id ?? '')
  const farmHouses = farmHousesQuery.houses
  // Nhà đang lọc; null là tất cả nhà. Farm chỉ có một nhà thì "tất cả nhà" chính là nhà đó, để có luôn ô Khu vực
  const house = isAllFarms
    ? null
    : (farmHouses.find(item => item._id === pickedHouseId) ?? (farmHouses.length === 1 ? farmHouses[0] : null))
  const farmNameById = new Map(farmQuery.farms.map(item => [item._id, item.name]))
  // Nhà trong phạm vi: một nhà, mọi nhà của farm, hay mọi nhà của mọi farm (ghi thêm tên farm vì hai farm có thể có nhà trùng tên)
  const scopeHouses = house
    ? [house]
    : isAllFarms
      ? allHousesQuery.houses.map(item => ({ _id: item._id, name: `${farmNameById.get(item.farm_id) ?? '_'} · ${item.name}` }))
      : farmHouses
  const inventory = useDeviceInventory(scopeHouses, showsRemoved)
  const houseZones = house ? inventory.zones.filter(item => item.house_id === house._id) : []
  const zone = houseZones.find(item => item._id === pickedZoneId) ?? null
  // Mở từ một nhà thì chờ biết farm của nhà đó, để không hiện thiết bị của farm xem gần nhất rồi mới đổi
  const isLinkPending = pickedFarmId === undefined && pickedHouseId !== null && allHousesQuery.isLoading
  const isListLoading =
    isLinkPending || (isAllFarms ? allHousesQuery.isLoading : farmHousesQuery.isLoading) || inventory.isLoading
  // Tải lỗi thì danh sách chưa đủ để kết luận thiết bị của link đã bị gỡ
  const isListFailed = farmQuery.isError || (isAllFarms ? allHousesQuery.isError : farmHousesQuery.isError) || inventory.isError

  const selectHouse = (houseId: string | null) => {
    setPickedZoneId(null)
    setPickedHouseId(houseId)
  }

  const filterBarProps: FarmHouseFilterBarProps = {
    farms: farmQuery.farms,
    farm,
    onSelectFarm: farmId => {
      selectHouse(null)
      setPickedFarmId(farmId)
      rememberFarm(farmId)
    },
    houses: farmHouses,
    house,
    onSelectHouse: selectHouse,
    allHouses: { label: t('Tất cả nhà'), onSelect: () => selectHouse(null) },
    allFarms: farmQuery.hasMultipleFarms
      ? {
          label: t('Tất cả trang trại'),
          onSelect: () => {
            selectHouse(null)
            setPickedFarmId(null)
          },
        }
      : undefined,
    zoneFilter: { zones: houseZones, zoneId: zone?._id ?? null, onSelectZone: setPickedZoneId },
  }

  return {
    farmQuery,
    inventory,
    scopeHouses,
    items: filterDevicesByZone(inventory.items, zone),
    isListLoading,
    isListSettled: !farmQuery.isLoading && !isListLoading && !isListFailed,
    filterBarProps,
  }
}
