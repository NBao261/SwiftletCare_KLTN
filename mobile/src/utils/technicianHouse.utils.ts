import type { CameraNode, House, SensorNode, Zone } from '@/types'

// Tình trạng một nhà trong danh sách Nhà được giao, như web: cần xử lý (cảnh báo đang mở hoặc thiết bị mất kết nối), bình
// thường, hoặc chưa có thiết bị nào để theo dõi
export type TechnicianHouseHealth = 'attention' | 'normal' | 'empty'
export type TechnicianHouseFilter = 'all' | TechnicianHouseHealth

// Ô tìm chỉ hiện khi nhiều nhà, như web; vài nhà thì nhìn là thấy hết
export const HOUSE_SEARCH_FROM = 6

// Thiết bị của một nhà (controller của các tầng + camera): tổng, online, mất kết nối. PENDING (chưa nối lần nào) chỉ tính vào tổng
export interface HouseDeviceCounts {
  total: number
  online: number
  offline: number
}

export interface TechnicianHouseRow {
  house: House
  // Tên farm khi được giao nhà ở từ 2 farm; một farm thì null
  farmName: string | null
  // Cảnh báo còn hiệu lực của nhà (gồm cảnh báo các tầng); null khi chưa tải được
  openAlertCount: number | null
  devices: HouseDeviceCounts
  health: TechnicianHouseHealth
}

const EMPTY_COUNTS: HouseDeviceCounts = { total: 0, online: 0, offline: 0 }
// Nhà cần xử lý lên đầu, rồi bình thường, cuối cùng là nhà chưa có thiết bị
const HEALTH_ORDER: Record<TechnicianHouseHealth, number> = { attention: 0, normal: 1, empty: 2 }

// Đếm thiết bị theo nhà: controller tra nhà qua tầng, camera có sẵn nhà
export function countDevicesByHouse(
  zones: readonly Pick<Zone, '_id' | 'house_id'>[],
  sensorNodes: readonly Pick<SensorNode, 'zone_id' | 'status'>[],
  cameraNodes: readonly Pick<CameraNode, 'house_id' | 'status'>[],
): Map<string, HouseDeviceCounts> {
  const houseByZone = new Map(zones.map(zone => [zone._id, zone.house_id]))
  const counts = new Map<string, HouseDeviceCounts>()
  const add = (houseId: string | undefined, status: string) => {
    if (!houseId) return
    const current = counts.get(houseId) ?? { ...EMPTY_COUNTS }
    current.total += 1
    if (status === 'ONLINE') current.online += 1
    if (status === 'OFFLINE') current.offline += 1
    counts.set(houseId, current)
  }
  for (const node of sensorNodes) add(houseByZone.get(node.zone_id), node.status)
  for (const camera of cameraNodes) add(camera.house_id, camera.status)
  return counts
}

export function getTechnicianHouseHealth(openAlertCount: number | null, devices: HouseDeviceCounts): TechnicianHouseHealth {
  if ((openAlertCount ?? 0) > 0 || devices.offline > 0) return 'attention'
  return devices.total === 0 ? 'empty' : 'normal'
}

// Dựng các dòng của danh sách: tình trạng từng nhà từ số cảnh báo và thiết bị
export function buildTechnicianHouseRows(
  houses: readonly House[],
  farmNameById: ReadonlyMap<string, string>,
  openAlertCountByHouse: ReadonlyMap<string, number>,
  deviceCountsByHouse: ReadonlyMap<string, HouseDeviceCounts>,
): TechnicianHouseRow[] {
  const hasMultipleFarms = new Set(houses.map(house => house.farm_id)).size > 1
  return houses.map(house => {
    const openAlertCount = openAlertCountByHouse.get(house._id) ?? null
    const devices = deviceCountsByHouse.get(house._id) ?? EMPTY_COUNTS
    return {
      house,
      farmName: hasMultipleFarms ? (farmNameById.get(house.farm_id) ?? null) : null,
      openAlertCount,
      devices,
      health: getTechnicianHouseHealth(openAlertCount, devices),
    }
  })
}

// Bỏ dấu và viết thường để tìm "nha a" ra "Nhà A"
function foldText(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

// Số nhà mỗi nhóm cho chip lọc
export function countHousesByHealth(rows: readonly TechnicianHouseRow[]): Record<TechnicianHouseFilter, number> {
  const counts: Record<TechnicianHouseFilter, number> = { all: rows.length, attention: 0, normal: 0, empty: 0 }
  for (const row of rows) counts[row.health] += 1
  return counts
}

// Lọc theo nhóm và từ khoá (tên nhà, tên farm), rồi xếp: nhà cần xử lý lên đầu, nhiều cảnh báo trước; cùng mức giữ thứ tự cũ
export function selectTechnicianHouses(
  rows: readonly TechnicianHouseRow[],
  filter: TechnicianHouseFilter,
  query: string,
): TechnicianHouseRow[] {
  const keyword = foldText(query.trim())
  return rows
    .filter(row => filter === 'all' || row.health === filter)
    .filter(row => !keyword || foldText(`${row.house.name} ${row.farmName ?? ''}`).includes(keyword))
    .map((row, index) => ({ row, index }))
    .sort(
      (a, b) =>
        HEALTH_ORDER[a.row.health] - HEALTH_ORDER[b.row.health] ||
        (b.row.openAlertCount ?? 0) - (a.row.openAlertCount ?? 0) ||
        a.index - b.index,
    )
    .map(item => item.row)
}

// Ba tab của màn nhà kỹ thuật viên (user, 03/12/2026): "Việc" (cảnh báo chờ xác nhận, ca, phiếu), "Thiết bị" (camera, cảm biến, relay,
// thiết bị) và "Lịch sử" (xem lại, đánh giá)
export type TechnicianHouseTab = 'work' | 'devices' | 'history'

const TECHNICIAN_HOUSE_TABS: readonly TechnicianHouseTab[] = ['work', 'devices', 'history']

// Tham số ?tab của route (cảnh báo tỉ lệ về tổ mở 'history'); không có hoặc giá trị lạ thì null: màn tự chọn tab theo việc còn chờ
export function parseTechnicianHouseTab(value: string | undefined): TechnicianHouseTab | null {
  return TECHNICIAN_HOUSE_TABS.find(tab => tab === value) ?? null
}

// Tab mở mặc định: nhà còn cảnh báo chờ xác nhận hoặc phiếu đang mở thì "Việc", không còn gì thì thẳng "Thiết bị" (không mở tab trống)
export function pickTechnicianHouseTab(pendingWorkCount: number): TechnicianHouseTab {
  return pendingWorkCount > 0 ? 'work' : 'devices'
}
