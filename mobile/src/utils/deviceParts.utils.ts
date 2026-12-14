import type { Alert, SensorNode, TelemetryRecord } from '@/types'

// Bộ phận của một bộ điều khiển, như bảng bộ phận ở sheet thiết bị của web (zoneComponents.ts): 5 cảm biến RS485, micro đo âm
// thanh, loa ru và 2 relay chấp hành
export type DevicePartKind =
  | 'temperature'
  | 'humidity'
  | 'light'
  | 'nh3'
  | 'co2'
  | 'sound'
  | 'speaker'
  | 'misting'
  | 'ventilation'

// ok: có số đo mới · on / off: relay, loa · fault: lỗi · missing: không thấy module loa · stale: số đo đã cũ · noData: chưa có số
// đo · offline / pending: theo trạng thái bộ điều khiển
export type DevicePartStatus = 'ok' | 'on' | 'off' | 'fault' | 'missing' | 'stale' | 'noData' | 'offline' | 'pending'

export interface DevicePart {
  kind: DevicePartKind
  status: DevicePartStatus
  // Số đo mới nhất (cảm biến) hoặc dòng đo (bơm, quạt) và lúc đo
  value?: number
  readingAt?: string
  // Bơm, quạt lỗi vì dòng đo không theo relay (ACTUATOR_FAULT)
  isCurrentFault?: boolean
}

// Thứ tự trên màn: cảm biến trước, thiết bị chấp hành sau (như web)
export const DEVICE_PART_KINDS: DevicePartKind[] = [
  'temperature',
  'humidity',
  'light',
  'nh3',
  'co2',
  'sound',
  'speaker',
  'misting',
  'ventilation',
]

// Số đo cũ hơn mốc này thì coi là cảm biến không còn gửi (web READING_FRESH_MS)
export const READING_FRESH_MS = 15 * 60 * 1000

const READING_FIELD: Partial<Record<DevicePartKind, keyof TelemetryRecord>> = {
  temperature: 'temperature',
  humidity: 'humidity',
  light: 'light_lux',
  nh3: 'nh3_ppm',
  co2: 'co2_ppm',
  sound: 'sound_db',
}

const CURRENT_FIELD: Record<'misting' | 'ventilation', 'pump_current_a' | 'fan_current_a'> = {
  misting: 'pump_current_a',
  ventilation: 'fan_current_a',
}

// Trạng thái tính là lỗi (cam trên màn)
export const FAULT_PART_STATUSES = new Set<DevicePartStatus>(['fault', 'missing', 'offline'])

// Loại cảnh báo còn mở của bộ điều khiển; ACTUATOR_FAULT ghi kèm tải để tính lỗi đúng bơm hay quạt
function getOpenAlertTypes(alerts: Pick<Alert, 'type' | 'status' | 'details'>[]): Set<string> {
  const types = new Set<string>()
  for (const alert of alerts) {
    if (alert.status === 'RESOLVED' || alert.status === 'DISMISSED') continue
    types.add(alert.type)
    const load = alert.details?.load
    if (alert.type === 'ACTUATOR_FAULT' && typeof load === 'string') types.add(`ACTUATOR_FAULT:${load}`)
  }
  return types
}

function getPart(
  kind: DevicePartKind,
  controller: Pick<SensorNode, 'status' | 'relay_states' | 'speaker_ready' | 'audio'>,
  reading: TelemetryRecord | undefined,
  alertTypes: Set<string>,
  now: number,
): DevicePart {
  if (controller.status === 'PENDING') return { kind, status: 'pending' }
  if (controller.status === 'OFFLINE') return { kind, status: 'offline' }
  const isFresh = reading !== undefined && now - new Date(reading.timestamp).getTime() <= READING_FRESH_MS

  if (kind === 'speaker') {
    if (alertTypes.has('SPEAKER_FAILURE')) return { kind, status: 'fault' }
    // Firmware từ 2.4.2 báo module loa có trả lời không; bản cũ không báo thì theo relay và trạng thái phát
    if (controller.speaker_ready === false) return { kind, status: 'missing' }
    return { kind, status: controller.relay_states?.speaker && controller.audio?.playing ? 'on' : 'off' }
  }
  if (kind === 'misting' || kind === 'ventilation') {
    // Dòng đo đã cũ thì không hiện để khỏi hiểu nhầm là đang chạy
    const current = reading?.[CURRENT_FIELD[kind]]
    const measured = typeof current === 'number' && isFresh && reading ? { value: current, readingAt: reading.timestamp } : {}
    if (alertTypes.has(`ACTUATOR_FAULT:${kind}`)) return { kind, ...measured, status: 'fault', isCurrentFault: true }
    if (kind === 'misting' && alertTypes.has('MISTING_INEFFECTIVE')) return { kind, ...measured, status: 'fault' }
    return { kind, ...measured, status: controller.relay_states?.[kind] ? 'on' : 'off' }
  }

  const field = READING_FIELD[kind]
  const raw = reading && field ? reading[field] : undefined
  const value = typeof raw === 'number' ? raw : undefined
  // Số đo mới là bằng chứng cảm biến đang chạy: cảnh báo bus cũ không che được nó
  if (reading && isFresh && value !== undefined) return { kind, status: 'ok', value, readingAt: reading.timestamp }
  if (alertTypes.has('RS485_BUS_FAILURE')) return { kind, status: 'fault', value, readingAt: reading?.timestamp }
  if (!reading) return { kind, status: 'noData' }
  if (!isFresh) return { kind, status: 'stale', value, readingAt: reading.timestamp }
  // Bộ điều khiển vẫn gửi số đo nhưng thiếu riêng cảm biến này: cảm biến không phản hồi
  return { kind, status: 'fault', readingAt: reading.timestamp }
}

// Trạng thái từng bộ phận của một bộ điều khiển từ số đo mới nhất của nó và các cảnh báo còn mở; O(bộ phận + cảnh báo). Số đo của
// bộ điều khiển khác (Zone vừa đổi máy) không tính
export function buildDeviceParts(
  controller: Pick<SensorNode, '_id' | 'status' | 'relay_states' | 'speaker_ready' | 'audio'>,
  latestReading: TelemetryRecord | undefined,
  openAlerts: Pick<Alert, 'type' | 'status' | 'details'>[],
  now: number = Date.now(),
): DevicePart[] {
  const reading = latestReading?.node_id === controller._id ? latestReading : undefined
  const alertTypes = getOpenAlertTypes(openAlerts)
  return DEVICE_PART_KINDS.map(kind => getPart(kind, controller, reading, alertTypes, now))
}
