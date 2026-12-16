import type { Alert, CameraNode, House, OtaPending, OtaStage, SensorNode, Zone } from '@/types'
import { DEVICE_ALERT_TYPES } from '@/utils/alertList.utils'
import { formatTimeAgo } from '@/utils/date.utils'
import { getOtaFailureCause, getWifiQuality, supportsRemoteRestart } from '@/utils/device.utils'
import { t } from '@/utils/i18n.utils'

// Một thiết bị: bộ điều khiển của một tầng hoặc camera đếm chim của cả nhà, cùng dạng với thiết bị mở ở sheet chi tiết
export type DeviceEntry = { kind: 'controller'; device: SensorNode } | { kind: 'camera'; device: CameraNode }

// Thiết bị còn PENDING quá ngần này sau khi đăng ký thì coi là chưa kết nối được (BR-27), như web
export const PENDING_LIMIT_MS = 15 * 60_000

// Việc cần làm cho tình trạng của thiết bị (FARM-FR-015): warn = cần người xử lý (chữ cam), info = chỉ để biết
export interface DeviceWork {
  text: string
  tone: 'warn' | 'info'
}

// Câu theo bước cập nhật firmware bộ điều khiển báo (firmware từ 2.4.11), như web (work.ota*)
const OTA_STAGE_TEXTS: Record<OtaStage, string> = {
  RECEIVED: 'Bộ điều khiển đã nhận lệnh cập nhật lên firmware {version}, đang kết nối máy chủ tải.',
  DOWNLOADING: 'Đang tải firmware {version}: {percent}%.',
  REBOOTING: 'Đã tải xong firmware {version}, bộ điều khiển đang khởi động lại.',
}

// Câu của camera IP lỗi (FARM-FR-004b), như web (work.cam.*)
const CAMERA_PROBLEM_TEXTS: Partial<Record<NonNullable<CameraNode['camera_status']>, string>> = {
  NO_SOURCE: 'Chưa nhập địa chỉ camera IP.',
  AUTH_FAILED: 'Sai tài khoản hoặc mật khẩu camera IP.',
  UNREACHABLE: 'Không kết nối được camera IP.',
  NO_FRAMES: 'Kết nối được camera IP nhưng không có hình.',
}

// PENDING quá 15 phút: backend đã đánh dấu quá hạn (activation_overdue_at), hoặc tự tính từ lúc đăng ký
function isPendingLate(device: SensorNode | CameraNode, now: number): boolean {
  if (device.activation_overdue_at) return true
  if (!device.registered_at) return false
  return now - new Date(device.registered_at).getTime() >= PENDING_LIMIT_MS
}

// Câu của lần cập nhật firmware đang chạy: theo bước bộ điều khiển báo, chưa báo bước (firmware cũ hơn 2.4.11) thì câu chung
export function getOtaPendingText(pending: OtaPending): string {
  const stage = pending.progress?.stage
  return stage
    ? t(OTA_STAGE_TEXTS[stage], { version: pending.version, percent: pending.progress?.percent ?? 0 })
    : t('Đang cập nhật lên firmware {version}. Bộ điều khiển tự khởi động lại khi xong.', { version: pending.version })
}

// Câu của bộ điều khiển đang trực tuyến: đang cập nhật firmware, cập nhật không lên, sóng yếu, firmware cũ; không có gì thì null
function getOnlineControllerWork(controller: SensorNode): DeviceWork | null {
  if (controller.ota_pending) return { text: getOtaPendingText(controller.ota_pending), tone: 'info' }
  const failure = controller.ota_failed
  if (failure) {
    const summary = t('Cập nhật lên firmware {version} không thành công, bộ điều khiển vẫn chạy bản cũ.', {
      version: failure.version,
    })
    return { text: `${summary} ${getOtaFailureCause(failure.reason)}`, tone: 'warn' }
  }
  if (getWifiQuality(controller.rssi) === 'weak') return { text: t('Sóng Wi-Fi yếu, dễ mất kết nối.'), tone: 'info' }
  if (!supportsRemoteRestart(controller.firmware_version)) {
    return { text: t('Firmware cũ nên chưa khởi động lại từ xa được.'), tone: 'info' }
  }
  return null
}

// Tình trạng thiết bị → một câu việc cần làm, cùng câu và thứ tự với web (deviceWork.ts); null = không có gì cần nói
export function getDeviceWork(entry: DeviceEntry, now: number): DeviceWork | null {
  const { device } = entry
  if (device.status === 'PENDING') {
    return isPendingLate(device, now)
      ? { text: t('Chưa kết nối sau 15 phút. Kiểm mật khẩu Wi-Fi và sóng tại tầng, rồi thiết lập lại.'), tone: 'warn' }
      : { text: t('Đang chờ kết nối lần đầu.'), tone: 'info' }
  }
  if (device.status === 'OFFLINE') {
    if (entry.kind === 'camera') {
      return { text: t('Camera đếm chim mất kết nối. Kiểm máy chạy camera đếm chim và mạng tại nhà.'), tone: 'warn' }
    }
    return device.last_heartbeat
      ? {
          text: t(
            'Mất kết nối, lần cuối {time}. Kiểm nguồn điện và Wi-Fi tại nhà; nhà vừa đổi Wi-Fi thì bấm Cài lại Wi-Fi trong chi tiết thiết bị.',
            { time: formatTimeAgo(device.last_heartbeat) },
          ),
          tone: 'warn',
        }
      : {
          text: t(
            'Mất kết nối. Kiểm nguồn điện và Wi-Fi tại nhà; nhà vừa đổi Wi-Fi thì bấm Cài lại Wi-Fi trong chi tiết thiết bị.',
          ),
          tone: 'warn',
        }
  }
  if (entry.kind === 'camera') {
    const problemText = entry.device.camera_status ? CAMERA_PROBLEM_TEXTS[entry.device.camera_status] : undefined
    return problemText ? { text: t(problemText), tone: 'warn' } : null
  }
  return getOnlineControllerWork(entry.device)
}

// Thiết bị đáng xem trước: cần người xử lý, hoặc còn cảnh báo thiết bị đang mở
export function needsAttention(entry: DeviceEntry, openAlertCount: number, now: number): boolean {
  return getDeviceWork(entry, now)?.tone === 'warn' || openAlertCount > 0
}

// Mất kết nối lên đầu, rồi các lỗi khác, cuối cùng thiết bị chỉ còn cảnh báo mở
function getAttentionRank(entry: DeviceEntry, now: number): number {
  if (entry.device.status === 'OFFLINE') return 0
  return getDeviceWork(entry, now)?.tone === 'warn' ? 1 : 2
}

// Thứ tự của tab "Cần xử lý", như web: theo hạng ở trên, cùng hạng thì mất kết nối lâu nhất lên đầu; chưa từng có tín hiệu xếp sau
export function compareAttention(first: DeviceEntry, second: DeviceEntry, now: number): number {
  const byRank = getAttentionRank(first, now) - getAttentionRank(second, now)
  if (byRank !== 0) return byRank
  const getLastSeen = (entry: DeviceEntry) =>
    entry.device.last_heartbeat ? new Date(entry.device.last_heartbeat).getTime() : Number.POSITIVE_INFINITY
  return getLastSeen(first) - getLastSeen(second)
}

// Thêm một phần tử vào nhóm của khoá, tạo nhóm khi chưa có
function appendToGroup<Item>(groups: Map<string, Item[]>, key: string, item: Item): void {
  const group = groups.get(key)
  if (group) group.push(item)
  else groups.set(key, [item])
}

// Gom cảnh báo đang mở của các nhà theo thiết bị trong một lượt duyệt; cảnh báo suy luận của nhà không thuộc thiết bị nào
export function groupDeviceAlertsByNode<Item extends Pick<Alert, 'node_id' | 'type'>>(
  alerts: readonly Item[],
): Map<string, Item[]> {
  const alertsByNode = new Map<string, Item[]>()
  for (const alert of alerts) {
    if (alert.node_id && DEVICE_ALERT_TYPES.includes(alert.type)) appendToGroup(alertsByNode, alert.node_id, alert)
  }
  return alertsByNode
}

// Một dòng của màn Thiết bị: thiết bị, nhà, tầng (camera thuộc cả nhà nên null) và số cảnh báo thiết bị đang mở
export interface DeviceListItem {
  entry: DeviceEntry
  houseId: string
  houseName: string
  zoneName: string | null
  openAlertCount: number
}

interface DeviceListInput {
  // Nhà trong phạm vi đang xem, theo thứ tự hiện (nhà ghim trước)
  houses: readonly Pick<House, '_id' | 'name'>[]
  // Tầng của các nhà đó, trong mỗi nhà tầng tạo trước đứng đầu
  zones: readonly Pick<Zone, '_id' | 'house_id' | 'name'>[]
  controllers: readonly SensorNode[]
  cameras: readonly CameraNode[]
  alertsByNode: ReadonlyMap<string, readonly unknown[]>
}

// Dựng danh sách theo thứ tự nhà, trong mỗi nhà camera trước rồi bộ điều khiển theo thứ tự tầng; thiết bị ngoài phạm vi bị bỏ
export function buildDeviceList({ houses, zones, controllers, cameras, alertsByNode }: DeviceListInput): DeviceListItem[] {
  const zoneById = new Map(zones.map(zone => [zone._id, zone]))
  const zoneOrder = new Map(zones.map((zone, index) => [zone._id, index]))
  const camerasByHouse = new Map<string, CameraNode[]>()
  for (const camera of cameras) appendToGroup(camerasByHouse, camera.house_id, camera)
  const controllersByHouse = new Map<string, SensorNode[]>()
  for (const controller of controllers) {
    const houseId = zoneById.get(controller.zone_id)?.house_id
    if (houseId) appendToGroup(controllersByHouse, houseId, controller)
  }
  const byDeviceId = (first: { device_id: string }, second: { device_id: string }) =>
    first.device_id.localeCompare(second.device_id)
  const byZoneThenId = (first: SensorNode, second: SensorNode) =>
    (zoneOrder.get(first.zone_id) ?? 0) - (zoneOrder.get(second.zone_id) ?? 0) || byDeviceId(first, second)

  return houses.flatMap(house => {
    const openAlertCountOf = (deviceId: string) => alertsByNode.get(deviceId)?.length ?? 0
    const houseCameras = [...(camerasByHouse.get(house._id) ?? [])].sort(byDeviceId).map(device => ({
      entry: { kind: 'camera' as const, device },
      houseId: house._id,
      houseName: house.name,
      zoneName: null,
      openAlertCount: openAlertCountOf(device._id),
    }))
    const houseControllers = [...(controllersByHouse.get(house._id) ?? [])].sort(byZoneThenId).map(device => ({
      entry: { kind: 'controller' as const, device },
      houseId: house._id,
      houseName: house.name,
      zoneName: zoneById.get(device.zone_id)?.name ?? null,
      openAlertCount: openAlertCountOf(device._id),
    }))
    return [...houseCameras, ...houseControllers]
  })
}

// Một thiết bị gỡ trong 24 giờ của các nhà đang xem, kèm nơi nó từng lắp (FARM-FR-008)
export interface RemovedDeviceListItem {
  kind: 'controller' | 'camera'
  _id: string
  device_id: string
  decommissioned_at?: string | null
  decommission_reason?: string | null
  restorable_until: string
  place: string
}

interface RemovedDeviceListInput {
  houses: readonly Pick<House, '_id' | 'name'>[]
  zones: readonly Pick<Zone, '_id' | 'house_id' | 'name'>[]
  controllers: readonly (SensorNode & { restorable_until: string })[]
  cameras: readonly (CameraNode & { restorable_until: string })[]
}

// Thiết bị đã gỡ thuộc các nhà đang xem, gỡ gần nhất lên đầu; bộ điều khiển theo tầng nó từng lắp, camera theo nhà
export function buildRemovedDeviceList({ houses, zones, controllers, cameras }: RemovedDeviceListInput): RemovedDeviceListItem[] {
  const houseNameById = new Map(houses.map(house => [house._id, house.name]))
  const zoneById = new Map(zones.map(zone => [zone._id, zone]))
  const toItem = (
    kind: RemovedDeviceListItem['kind'],
    device: (SensorNode | CameraNode) & { restorable_until: string },
    place: string,
  ): RemovedDeviceListItem => ({
    kind,
    _id: device._id,
    device_id: device.device_id,
    decommissioned_at: device.decommissioned_at,
    decommission_reason: device.decommission_reason,
    restorable_until: device.restorable_until,
    place,
  })
  const items: RemovedDeviceListItem[] = []
  for (const camera of cameras) {
    const houseName = houseNameById.get(camera.house_id)
    if (houseName !== undefined) items.push(toItem('camera', camera, `${houseName} · ${t('Cả nhà')}`))
  }
  for (const controller of controllers) {
    const zone = zoneById.get(controller.zone_id)
    const houseName = zone ? houseNameById.get(zone.house_id) : undefined
    if (zone && houseName !== undefined) items.push(toItem('controller', controller, `${houseName} · ${zone.name}`))
  }
  const removedAt = (item: RemovedDeviceListItem) => (item.decommissioned_at ? new Date(item.decommissioned_at).getTime() : 0)
  return items.sort((first, second) => removedAt(second) - removedAt(first))
}

// Bốn tab của màn Thiết bị, như web: Tất cả · Cần xử lý · Online · Chờ
export type DeviceTab = 'all' | 'attention' | 'ONLINE' | 'PENDING'
export const DEVICE_TABS: readonly DeviceTab[] = ['all', 'attention', 'ONLINE', 'PENDING']

// Thiết bị của một tab; tab "Cần xử lý" xếp theo compareAttention, các tab khác giữ thứ tự theo nhà
export function filterDevicesByTab(items: readonly DeviceListItem[], tab: DeviceTab, now: number): DeviceListItem[] {
  if (tab === 'all') return [...items]
  if (tab === 'attention') {
    return items
      .filter(item => needsAttention(item.entry, item.openAlertCount, now))
      .sort((first, second) => compareAttention(first.entry, second.entry, now))
  }
  return items.filter(item => item.entry.device.status === tab)
}

// Số thiết bị cần xử lý, ghi trên tab
export function countAttention(items: readonly DeviceListItem[], now: number): number {
  return items.filter(item => needsAttention(item.entry, item.openAlertCount, now)).length
}

// Tab mở sẵn theo tham số của link (?tab=attention…); giá trị lạ thì null
export function parseDeviceTab(value: string | undefined): DeviceTab | null {
  return DEVICE_TABS.find(tab => tab === value) ?? null
}

// Chọn một tầng thì còn bộ điều khiển của tầng đó và camera của nhà có tầng đó, như bộ lọc Zone của web
export function filterDevicesByZone(
  items: readonly DeviceListItem[],
  zone: Pick<Zone, '_id' | 'house_id'> | null,
): DeviceListItem[] {
  if (!zone) return [...items]
  return items.filter(item =>
    item.entry.kind === 'camera' ? item.houseId === zone.house_id : item.entry.device.zone_id === zone._id,
  )
}
