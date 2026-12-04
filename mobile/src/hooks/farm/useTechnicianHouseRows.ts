import { useOpenAlertCountsOfHouses } from '@/hooks/alert/useOpenAlertCountsOfHouses'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { useZonesOfHouses } from '@/hooks/farm/useZonesOfHouses'
import { buildTechnicianHouseRows, countDevicesByHouse } from '@/utils/technicianHouse.utils'

// Các nhà được giao của kỹ thuật viên kèm tình trạng (cảnh báo đang mở, thiết bị online / mất kết nối) và ca của chính mình
// (house.roster) — dữ liệu của tab Nhà được giao và khối "Nhà cần xử lý" ở Trang chủ, dùng chung cache với màn nhà
export function useTechnicianHouseRows() {
  const farmsQuery = useFarms()
  const housesQuery = useAllHouses()
  const houseIds = housesQuery.houses.map(house => house._id)
  const zonesQuery = useZonesOfHouses(houseIds)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const alertCounts = useOpenAlertCountsOfHouses(houseIds)
  const farmNameById = new Map((farmsQuery.data?.data ?? []).map(farm => [farm._id, farm.name]))
  const deviceCounts = countDevicesByHouse(zonesQuery.zones, sensorNodesQuery.data?.data ?? [], cameraNodesQuery.data?.data ?? [])

  return {
    houses: housesQuery.houses,
    rows: buildTechnicianHouseRows(housesQuery.houses, farmNameById, alertCounts.countByHouse, deviceCounts),
    // Danh sách nhà là phần chính; số cảnh báo, thiết bị tải sau thì thẻ hiện "_" cho tới khi có
    isLoading: housesQuery.isLoading,
    isError: housesQuery.isError,
    isDetailLoading: zonesQuery.isLoading || sensorNodesQuery.isLoading || cameraNodesQuery.isLoading || alertCounts.isLoading,
    isDetailError: zonesQuery.isError || sensorNodesQuery.isError || cameraNodesQuery.isError || alertCounts.isError,
  }
}
