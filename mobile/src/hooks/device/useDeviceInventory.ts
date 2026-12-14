import { useOpenDeviceAlertsOfHouses } from '@/hooks/alert/useOpenDeviceAlertsOfHouses'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useDeviceStream } from '@/hooks/device/useDeviceStream'
import { useRemovedDevices } from '@/hooks/device/useRemovedDevices'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useZonesOfHouses } from '@/hooks/farm/useZonesOfHouses'
import type { House } from '@/types'
import { buildDeviceList, buildRemovedDeviceList } from '@/utils/deviceWork.utils'

// Dữ liệu của màn Thiết bị (FARM-FR-005, 008, 015): mọi bộ điều khiển và camera của các nhà đang xem kèm nhà, tầng và số cảnh báo
// thiết bị đang mở; thiết bị gỡ trong 24 giờ khi showsRemoved (người được gỡ, khôi phục). Thiết bị đổi trạng thái thì danh sách tải
// lại ngay (DEVICE_STATUS_CHANGE: app đã vào phòng của mọi nhà, mọi tầng — RealtimeSync)
export function useDeviceInventory(houses: readonly Pick<House, '_id' | 'name'>[], showsRemoved: boolean) {
  useDeviceStream()
  const houseIds = houses.map(house => house._id)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const zonesQuery = useZonesOfHouses(houseIds)
  const alerts = useOpenDeviceAlertsOfHouses(houseIds, houseIds.length > 0)
  const removed = useRemovedDevices(showsRemoved)

  const items = buildDeviceList({
    houses,
    zones: zonesQuery.zones,
    controllers: sensorNodesQuery.data?.data ?? [],
    cameras: cameraNodesQuery.data?.data ?? [],
    alertsByNode: alerts.alertsByNode,
  })
  const removedItems = showsRemoved
    ? buildRemovedDeviceList({ houses, zones: zonesQuery.zones, controllers: removed.controllers, cameras: removed.cameras })
    : []

  return {
    items,
    // Tầng của các nhà đang xem, cho ô lọc khu vực
    zones: zonesQuery.zones,
    removedItems,
    isLoading: sensorNodesQuery.isLoading || cameraNodesQuery.isLoading || zonesQuery.isLoading,
    isError: sensorNodesQuery.isError || cameraNodesQuery.isError || zonesQuery.isError,
    // Cảnh báo còn tải: số "Cần xử lý" chưa đủ (kỹ thuật viên chờ xong mới chọn tab mặc định, như web)
    isAlertsLoading: alerts.isLoading,
    isAlertsError: alerts.isError,
    isRemovedError: removed.isError,
    refetch: () => Promise.all([sensorNodesQuery.refetch(), cameraNodesQuery.refetch()]),
    refetchAlerts: alerts.refetch,
    refetchRemoved: removed.refetch,
  }
}
