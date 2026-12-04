import type { ConfigSyncState, DeviceStatus } from '@/types'
import { formatElapsed } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { formatDecimal } from '@/utils/number.utils'

export interface DeviceStatusSummary {
  total: number
  online: number
  offline: number
  pending: number
}

// Đếm thiết bị theo trạng thái kết nối trong một lượt duyệt
export function summarizeDeviceStatuses(statuses: DeviceStatus[]): DeviceStatusSummary {
  const summary: DeviceStatusSummary = { total: statuses.length, online: 0, offline: 0, pending: 0 }
  for (const status of statuses) {
    if (status === 'ONLINE') summary.online += 1
    else if (status === 'OFFLINE') summary.offline += 1
    else summary.pending += 1
  }
  return summary
}

// Bước "Đã áp cấu hình khu vực" khi setup controller (FARM-FR-012, ENV-FR-027)
export type ConfigApplyStep = 'waiting-connection' | 'waiting-config' | 'applied' | 'mismatch' | 'unknown'

// Đọc bước áp cấu hình từ trạng thái kết nối và config_sync: chưa kết nối hoặc đang mất kết nối thì chờ kết nối (controller chỉ
// nhận cấu hình khi trực tuyến); MISMATCH là đã quá 3 heartbeat vẫn báo bản cũ (BR-24); UNKNOWN là firmware trước 2.1.0 không
// báo phiên bản, nên không chờ được nữa
export function getConfigApplyStep(status: DeviceStatus | null, configSync: ConfigSyncState | undefined): ConfigApplyStep {
  if (configSync === 'APPLIED') return 'applied'
  if (status === null || status === 'PENDING') return 'waiting-connection'
  if (configSync === 'UNKNOWN') return 'unknown'
  if (status === 'OFFLINE') return 'waiting-connection'
  if (configSync === 'MISMATCH') return 'mismatch'
  return 'waiting-config'
}

// Thao tác Farm Owner làm trên một thiết bị đã lắp (SF-01): dời khu vực và thay chỉ có ở controller (FARM-FR-007b, 008),
// camera gắn nhà nên chỉ gỡ được
export type DeviceAction = 'move' | 'replace' | 'camera-source' | 'remove'

// Thao tác trên một thiết bị đã lắp: controller dời, thay, gỡ; camera đếm chim nhập địa chỉ camera IP (FARM-FR-004b) và gỡ
export function getDeviceActions(kind: 'controller' | 'camera'): DeviceAction[] {
  return kind === 'controller' ? ['move', 'replace', 'remove'] : ['camera-source', 'remove']
}

// Dời được cả controller không trực tuyến (FARM-FR-007b): backend chỉ đổi khu vực, controller nhận cấu hình mới khi kết nối lại
export function appliesMoveOnReconnect(status: DeviceStatus): boolean {
  return status !== 'ONLINE'
}

// Thiết bị gỡ còn khôi phục được trong 24 giờ (FARM-FR-008, Report 3 §6.6); quá hạn backend trả 409
const RESTORE_WINDOW_MS = 24 * 60 * 60 * 1000

export function isWithinRestoreWindow(decommissionedAt: string, now: number = Date.now()): boolean {
  return now - new Date(decommissionedAt).getTime() <= RESTORE_WINDOW_MS
}

const BYTES_PER_KB = 1024

// Thời gian chạy từ lúc khởi động (FARM-FR-006): "3 giờ", "2 ngày"; chưa có thì "_"
export function formatUptime(bootedAt: string | undefined, now: number = Date.now()): string {
  if (!bootedAt) return '_'
  return formatElapsed(now - new Date(bootedAt).getTime())
}

// SYSTEM-FR-004 — nối "Giả lập" vào chữ trạng thái của thiết bị bộ giả lập: "Đang phát · Giả lập"; thiết bị thật giữ nguyên
export function withSimulatedLabel(text: string, simulated: boolean | undefined): string {
  return simulated ? `${text} · ${t('Giả lập')}` : text
}

// RAM còn trống, đổi byte sang KB: "142 KB"; chưa có thì "_"
export function formatFreeHeap(freeHeap: number | undefined): string {
  if (freeHeap === undefined) return '_'
  return `${formatDecimal(freeHeap / BYTES_PER_KB)} KB`
}

// Số thiết bị trực tuyến / tổng của một nhà (thẻ nhà ở tab Trang trại của chuyên gia)
export interface HouseDeviceCount {
  online: number
  total: number
}

// Đếm controller (theo nhà của Zone) và camera (gắn thẳng nhà) của từng nhà; thiết bị chưa kích hoạt (PENDING) vẫn tính vào tổng
export function countDevicesByHouse(
  controllers: readonly { zone_id: string; status: DeviceStatus }[],
  cameras: readonly { house_id: string; status: DeviceStatus }[],
  getHouseIdOfZone: (zoneId: string) => string | undefined,
): Map<string, HouseDeviceCount> {
  const counts = new Map<string, HouseDeviceCount>()
  const add = (houseId: string | undefined, status: DeviceStatus) => {
    if (!houseId) return
    const current = counts.get(houseId) ?? { online: 0, total: 0 }
    counts.set(houseId, { online: current.online + (status === 'ONLINE' ? 1 : 0), total: current.total + 1 })
  }
  for (const controller of controllers) add(getHouseIdOfZone(controller.zone_id), controller.status)
  for (const camera of cameras) add(camera.house_id, camera.status)
  return counts
}
