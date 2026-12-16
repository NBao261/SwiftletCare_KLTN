import type { ConfigSyncState, DeviceStatus, SensorNode } from '@/types'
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

const HOUR_MS = 60 * 60 * 1000

// Số giờ còn khôi phục được thiết bị đã gỡ, làm tròn lên như web (còn 30 phút vẫn ghi "còn 1 giờ"); hết hạn thì 0
export function getRestoreHoursLeft(restorableUntil: string, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(restorableUntil).getTime() - now) / HOUR_MS))
}

// Mã thiết bị in trên nhãn: cùng mẫu và độ dài với backend và web (device ID là tên đăng nhập và một đoạn topic trên broker)
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]+$/
export const DEVICE_ID_MAX_LENGTH = 40
export const ACTIVATION_KEY_MAX_LENGTH = 128
// Lý do gỡ, thay, khôi phục thiết bị: backend nhận tối đa chừng này ký tự, như web
export const DEVICE_REASON_MAX_LENGTH = 500

// Lỗi của mã thiết bị gõ tay (đã bỏ khoảng trắng hai đầu); trống thì null vì nút gửi đã khoá, hợp lệ cũng null
export function getDeviceIdError(raw: string): string | null {
  const deviceId = raw.trim()
  if (!deviceId) return null
  if (deviceId.length > DEVICE_ID_MAX_LENGTH) return t('Mã thiết bị tối đa {max} ký tự', { max: DEVICE_ID_MAX_LENGTH })
  if (!DEVICE_ID_PATTERN.test(deviceId)) return t('Mã thiết bị chỉ gồm chữ, số, dấu _ và -')
  return null
}

// Khởi động lại từ xa chỉ với firmware từ bản này (backend trả 501 khi cũ hơn, COMMAND_SUPPORT_SINCE), như web
export const RESTART_SUPPORT_SINCE = '1.4.0'

// Firmware nhận lệnh khởi động lại từ xa: từ RESTART_SUPPORT_SINCE trở lên. Phiên bản không đúng dạng x.y.z coi như chưa hỗ trợ
// (backend cũng vậy)
export function supportsRemoteRestart(version: string | undefined): boolean {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return false
  return compareFirmwareVersions(version, RESTART_SUPPORT_SINCE) >= 0
}

// Vì sao chưa khởi động lại từ xa được, như web; null là gửi được
export function getRestartBlockReason(controller: Pick<SensorNode, 'status' | 'firmware_version'>): string | null {
  if (controller.status !== 'ONLINE') return t('Chỉ khởi động lại được khi thiết bị đang trực tuyến')
  if (!supportsRemoteRestart(controller.firmware_version)) {
    return t('Firmware {version} chưa nhận lệnh khởi động lại từ xa, cần bản {min} trở lên', {
      version: controller.firmware_version || '_',
      min: RESTART_SUPPORT_SINCE,
    })
  }
  return null
}

// Chất lượng sóng Wi-Fi theo RSSI, cùng ngưỡng với web (lib/helpers.ts wifiQuality)
export type WifiQuality = 'excellent' | 'good' | 'fair' | 'weak'

const WIFI_EXCELLENT_MIN_DBM = -55
const WIFI_GOOD_MIN_DBM = -67
const WIFI_FAIR_MIN_DBM = -75

const WIFI_QUALITY_LABELS: Record<WifiQuality, string> = {
  excellent: 'Rất tốt',
  good: 'Tốt',
  fair: 'Khá',
  weak: 'Yếu',
}

// Chưa có số RSSI (thiết bị chưa gửi heartbeat) thì null
export function getWifiQuality(rssi: number | undefined): WifiQuality | null {
  if (rssi === undefined) return null
  if (rssi >= WIFI_EXCELLENT_MIN_DBM) return 'excellent'
  if (rssi >= WIFI_GOOD_MIN_DBM) return 'good'
  if (rssi >= WIFI_FAIR_MIN_DBM) return 'fair'
  return 'weak'
}

// Dòng sóng Wi-Fi ở chi tiết thiết bị: "Tốt · -60 dBm"; chưa có số thì "_"
export function formatWifiSignal(rssi: number | undefined): string {
  const quality = getWifiQuality(rssi)
  return quality === null ? '_' : `${t(WIFI_QUALITY_LABELS[quality])} · ${rssi} dBm`
}

// Lý do khởi động gần nhất do ESP32 báo (esp_reset_reason, firmware từ 1.4.0, FARM-FR-006), chữ như web (reset.*)
const RESET_REASON_LABELS: Readonly<Record<string, string | undefined>> = {
  POWERON: 'Cấp nguồn',
  EXT: 'Nút khởi động lại',
  SW: 'Lệnh khởi động lại hoặc cập nhật firmware',
  PANIC: 'Lỗi phần mềm',
  INT_WDT: 'Thiết bị bị treo',
  TASK_WDT: 'Thiết bị bị treo',
  WDT: 'Thiết bị bị treo',
  DEEPSLEEP: 'Thức dậy từ chế độ ngủ',
  BROWNOUT: 'Sụt áp nguồn',
  SDIO: 'Thẻ nhớ (SDIO)',
}

// Khởi động lại ngoài ý muốn (treo, lỗi phần mềm, sụt áp): đáng kiểm tra nguồn và firmware, tô cam như web
const UNEXPECTED_RESET_REASONS = new Set(['PANIC', 'INT_WDT', 'TASK_WDT', 'WDT', 'BROWNOUT'])

// Chưa có lý do (thiết bị chưa gửi heartbeat có chẩn đoán) thì "_"; lý do lạ thì "Không rõ"
export function getResetReasonLabel(reason: string | undefined): string {
  if (!reason) return '_'
  return t(RESET_REASON_LABELS[reason] ?? 'Không rõ')
}

export function isUnexpectedReset(reason: string | undefined): boolean {
  return reason !== undefined && UNEXPECTED_RESET_REASONS.has(reason)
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

// Firmware nhận lệnh đổi Wi-Fi từ xa từ bản này (backend WIFI_CHANGE_SINCE)
export const WIFI_CHANGE_SINCE = '2.4.4'
// Thử Wi-Fi mới 20 giây, khởi động lại và gửi heartbeat mất khoảng 1 phút; quá 3 phút thì thôi hỏi lại, như web
const WIFI_CHANGE_WATCH_MS = 3 * 60_000
// Giới hạn Wi-Fi của backend và firmware: tên 1–32 byte UTF-8, mật khẩu trống (mạng mở) hoặc 8–63 ký tự
const WIFI_SSID_MAX_BYTES = 32
const WIFI_PASSWORD_MIN_LENGTH = 8
const WIFI_PASSWORD_MAX_LENGTH = 63

// So hai phiên bản dạng "2.4.10": âm khi first cũ hơn, 0 khi bằng, dương khi mới hơn; phần không phải số tính là 0
export function compareFirmwareVersions(first: string, second: string): number {
  const firstParts = first.split('.').map(part => Number.parseInt(part, 10) || 0)
  const secondParts = second.split('.').map(part => Number.parseInt(part, 10) || 0)
  for (let index = 0; index < Math.max(firstParts.length, secondParts.length); index += 1) {
    const difference = (firstParts[index] ?? 0) - (secondParts[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

// Đổi Wi-Fi từ xa chỉ khi controller đang kết nối và chạy firmware đủ mới; còn lại cài lại tại chỗ qua mạng cài đặt
export function canChangeWifiRemotely(controller: Pick<SensorNode, 'status' | 'firmware_version'>): boolean {
  return controller.status === 'ONLINE' && compareFirmwareVersions(controller.firmware_version || '0', WIFI_CHANGE_SINCE) >= 0
}

// Số byte UTF-8 của chuỗi (tên Wi-Fi tiếng Việt có dấu tốn 2–3 byte một chữ)
function getUtf8ByteLength(text: string): number {
  return encodeURIComponent(text).replace(/%[0-9A-F]{2}/gi, '_').length
}

// Lỗi của form đổi Wi-Fi; hợp lệ thì null
export function getWifiChangeError(ssid: string, password: string): string | null {
  if (ssid.trim() === '' || getUtf8ByteLength(ssid) > WIFI_SSID_MAX_BYTES) return t('Nhập tên Wi-Fi, tối đa 32 ký tự.')
  if (password !== '' && (password.length < WIFI_PASSWORD_MIN_LENGTH || password.length > WIFI_PASSWORD_MAX_LENGTH)) {
    return t('Mật khẩu Wi-Fi có từ 8 đến 63 ký tự. Wi-Fi không có mật khẩu thì để trống.')
  }
  return null
}

// Lần đổi Wi-Fi còn chờ thiết bị báo kết quả (chưa quá 3 phút) thì màn hỏi lại danh sách controller
export function isWaitingForWifiChange(controller: Pick<SensorNode, 'wifi_change'>, now: number): boolean {
  const change = controller.wifi_change
  return change?.status === 'PENDING' && now - Date.parse(change.requested_at) < WIFI_CHANGE_WATCH_MS
}

// Lý do cập nhật firmware không lên được, viết cho người ở nhà yến (chữ như web, constants/devices.i18n.ts otaReason.*); bản ghi
// cũ không có lý do thì tính như quá giờ
export function getOtaFailureCause(reason: string | undefined): string {
  if (reason?.startsWith('HTTP_')) return t('Máy chủ tải firmware không cho tải. Gửi lại lệnh cập nhật để tải lại.')
  switch (reason) {
    case 'BAD_URL':
      return t('Link tải không hợp lệ. Nhờ Quản trị viên kiểm tra bản cập nhật.')
    case 'CONNECT':
      return t('Bộ điều khiển không kết nối được máy chủ tải firmware. Gửi lại khi Wi-Fi ổn định.')
    case 'NO_LENGTH':
      return t('Máy chủ tải không báo dung lượng file. Nhờ Quản trị viên kiểm tra bản cập nhật.')
    case 'NO_SPACE':
      return t('Bộ nhớ của bộ điều khiển không đủ chỗ cho bản mới. Nhờ Quản trị viên kiểm tra bản cập nhật.')
    case 'INCOMPLETE':
      return t('Mất mạng giữa lúc tải. Gửi lại khi Wi-Fi ổn định.')
    case 'SHA_MISMATCH':
      return t('File tải về bị hỏng. Gửi lại khi Wi-Fi ổn định.')
    case 'WRITE_FAILED':
      return t('Không ghi được bản mới vào bộ nhớ của bộ điều khiển. Gửi lại, lỗi lặp lại thì nhờ kỹ thuật viên kiểm tra.')
    default:
      return t('Bản mới không được xác nhận sau 30 phút, có thể đã quay về bản cũ. Gửi lại khi Wi-Fi ổn định.')
  }
}
