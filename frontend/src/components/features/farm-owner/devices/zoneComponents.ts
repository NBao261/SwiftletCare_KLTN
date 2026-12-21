import type { DeviceItem } from '@/components/features/farm-owner/devices/deviceInventory';
import type { Alert, SensorNode, TelemetryRecord } from '@/types';

// Bộ phận của 1 node cảm biến ESP32: 5 cảm biến RS485 + micro đo âm thanh, loa ru và 2 relay chấp hành
export type ComponentKind = 'temperature' | 'humidity' | 'light' | 'nh3' | 'co2' | 'sound' | 'speaker' | 'misting' | 'ventilation';

// Trạng thái 1 bộ phận
// missing: bộ điều khiển báo không thấy module (loa ru chưa gắn hoặc hỏng)
export type ComponentStatus = 'ok' | 'on' | 'off' | 'fault' | 'missing' | 'stale' | 'noData' | 'offline' | 'pending' | 'unchecked';

export interface ComponentItem {
  nodeId: string;
  deviceId: string;
  status: ComponentStatus;
  // Số đo mới nhất của cảm biến (đơn vị theo loại) và thời điểm đo
  value?: number;
  readingAt?: string;
  // Bơm, quạt: lỗi vì dòng đo không theo relay (ACTUATOR_FAULT), để tô số dòng điện
  currentFault?: boolean;
  // Bản ghi node lấy lúc kiểm tra: relay, loa, giờ chạy… để hiện mục Thông số
  detail?: SensorNode;
}

export interface ComponentGroup {
  kind: ComponentKind;
  items: ComponentItem[];
  faulty: number;
}

// Kết quả 1 lần bấm "Kiểm tra thiết bị": giữ nguyên tới lần bấm sau, không tự làm mới
export interface DeviceCheck {
  readings: Map<string, TelemetryRecord>;
  alerts: Alert[];
  details: Map<string, SensorNode>;
  checkedAt: number;
}

// Thứ tự nhóm trên màn: cảm biến trước, thiết bị chấp hành sau
export const COMPONENT_KINDS: ComponentKind[] = ['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound', 'speaker', 'misting', 'ventilation'];

// Cảm biến (có số đo) và thiết bị chấp hành (relay / loa)
export const SENSOR_KINDS = new Set<ComponentKind>(['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound']);

// Số đo cũ hơn mốc này thì coi là cảm biến không còn gửi
export const READING_FRESH_MS = 15 * 60 * 1000;

// Trường số đo trong telemetry của từng cảm biến
export const READING_FIELD: Partial<Record<ComponentKind, keyof TelemetryRecord>> = {
  temperature: 'temperature',
  humidity: 'humidity',
  light: 'light_lux',
  nh3: 'nh3_ppm',
  co2: 'co2_ppm',
  sound: 'sound_db',
};

// 5 module đi chung bus RS485 (ồn, CO2, NH3, ánh sáng, nhiệt độ + độ ẩm): cảm biến không có số đo mới lúc
// còn cảnh báo bus thì tính lỗi
const RS485_KINDS = new Set<ComponentKind>(['temperature', 'humidity', 'light', 'nh3', 'co2', 'sound']);

// Trường dòng điện trong telemetry của bơm và quạt (shunt của board rev B2)
export const CURRENT_FIELD: Record<'misting' | 'ventilation', 'pump_current_a' | 'fan_current_a'> = {
  misting: 'pump_current_a',
  ventilation: 'fan_current_a',
};

// Trạng thái tính là lỗi khi đếm (cam trên màn)
export const FAULT_STATUSES = new Set<ComponentStatus>(['fault', 'missing', 'offline']);

// Bản ghi telemetry mới nhất của từng node (lịch sử backend trả mới → cũ nhưng vẫn so thời gian cho chắc)
export function latestReadingByNode(records: TelemetryRecord[]): Map<string, TelemetryRecord> {
  const latest = new Map<string, TelemetryRecord>();
  for (const record of records) {
    if (!record.node_id) continue;
    const current = latest.get(record.node_id);
    if (!current || record.timestamp > current.timestamp) latest.set(record.node_id, record);
  }
  return latest;
}

// Loại cảnh báo đang mở của từng node: đã xử lý (RESOLVED) hoặc bị bác bỏ (DISMISSED) thì không tính
function openAlertTypesByNode(alerts: Alert[]): Map<string, Set<string>> {
  const types = new Map<string, Set<string>>();
  for (const alert of alerts) {
    if (!alert.node_id || alert.status === 'RESOLVED' || alert.status === 'DISMISSED') continue;
    const set = types.get(alert.node_id) ?? new Set<string>();
    set.add(alert.type);
    // Bơm, quạt chạy sai theo dòng đo: tính lỗi riêng cho đúng tải
    if (alert.type === 'ACTUATOR_FAULT' && alert.details?.load) set.add(`ACTUATOR_FAULT:${alert.details.load}`);
    // Mạch đo dòng không đọc được: không biết bơm, quạt có chạy đúng không, nên tính lỗi cả hai
    if (alert.type === 'ACTUATOR_FAULT' && alert.details?.fault === 'NO_READING') {
      set.add('ACTUATOR_FAULT:misting');
      set.add('ACTUATOR_FAULT:ventilation');
    }
    types.set(alert.node_id, set);
  }
  return types;
}

const NO_ALERTS = new Set<string>();

function componentStatus(kind: ComponentKind, node: DeviceItem, check: DeviceCheck | undefined, alertTypes: Set<string>): ComponentItem {
  const detail = check?.details.get(node.id);
  const item = { nodeId: node.id, deviceId: node.deviceId, detail };
  // Node không gửi tín hiệu thì mọi bộ phận theo trạng thái node (lấy lại lúc kiểm tra nếu có)
  const nodeStatus = detail?.status ?? node.status;
  if (nodeStatus === 'PENDING') return { ...item, status: 'pending' };
  if (nodeStatus === 'OFFLINE') return { ...item, status: 'offline' };
  // OFFLINE là trạng thái hư duy nhất của thiết bị
  if (!check) return { ...item, status: 'unchecked' };

  const relays = detail?.relay_states;
  if (kind === 'speaker') {
    if (alertTypes.has('SPEAKER_FAILURE')) return { ...item, status: 'fault' };
    // Firmware từ 2.4.2 báo module loa có trả lời không; firmware cũ không báo thì giữ cách cũ
    if (detail?.speaker_ready === false) return { ...item, status: 'missing' };
    return { ...item, status: relays?.speaker && detail?.audio?.playing ? 'on' : 'off' };
  }
  if (kind === 'misting' || kind === 'ventilation') {
    // Dòng đo mới nhất (A); số đã cũ thì không hiện để khỏi hiểu nhầm là đang chạy
    const reading = check.readings.get(node.id);
    const current = reading?.[CURRENT_FIELD[kind]];
    const isFresh = reading !== undefined && check.checkedAt - new Date(reading.timestamp).getTime() <= READING_FRESH_MS;
    const measured = typeof current === 'number' && isFresh ? { value: current, readingAt: reading.timestamp } : {};
    const currentFault = alertTypes.has(`ACTUATOR_FAULT:${kind}`);
    // Chỉ lỗi của chính thiết bị; phun sương không làm tăng độ ẩm (hết nước, tắc béc, cảm biến xa béc) nằm ở mục cảnh báo
    if (currentFault) return { ...item, ...measured, status: 'fault', currentFault };
    return { ...item, ...measured, status: relays?.[kind] ? 'on' : 'off' };
  }

  const reading = check.readings.get(node.id);
  const field = READING_FIELD[kind];
  const raw = reading && field ? reading[field] : undefined;
  const value = typeof raw === 'number' ? raw : undefined;
  const isFresh = reading !== undefined && check.checkedAt - new Date(reading.timestamp).getTime() <= READING_FRESH_MS;
  // Số đo mới là bằng chứng cảm biến đang chạy: cảnh báo bus cũ (firmware không báo "đã hết") không che được nó
  if (reading && isFresh && value !== undefined) return { ...item, status: 'ok', value, readingAt: reading.timestamp };
  if (RS485_KINDS.has(kind) && alertTypes.has('RS485_BUS_FAILURE')) return { ...item, status: 'fault', value, readingAt: reading?.timestamp };
  if (!reading) return { ...item, status: 'noData' };
  // Số đo đã cũ: vẫn hiện số cuối cùng kèm giờ đo
  if (!isFresh) return { ...item, status: 'stale', value, readingAt: reading.timestamp };
  // Node vẫn gửi số đo nhưng thiếu riêng cảm biến này = cảm biến không phản hồi
  return { ...item, status: 'fault', readingAt: reading.timestamp };
}

// Gom bộ phận các node trong Zone theo loại; O(node × loại)
export function buildZoneComponents(nodes: DeviceItem[], check?: DeviceCheck): ComponentGroup[] {
  const sensorNodes = nodes.filter(node => node.type === 'sensor');
  if (sensorNodes.length === 0) return [];
  const alertTypes = openAlertTypesByNode(check?.alerts ?? []);
  return COMPONENT_KINDS.map(kind => {
    const items = sensorNodes.map(node => componentStatus(kind, node, check, alertTypes.get(node.id) ?? NO_ALERTS));
    return { kind, items, faulty: items.filter(item => FAULT_STATUSES.has(item.status)).length };
  });
}

// Chưa biết thiết bị ổn hay hỏng
export type UnknownStatus = 'unchecked' | 'pending' | 'noData' | 'stale';

// Tóm tắt 1 nhóm cùng loại; unknown đếm theo lý do chưa biết
export interface GroupSummary {
  running: number;
  off: number;
  faulty: number;
  unknown: Partial<Record<UnknownStatus, number>>;
}

export function summarizeGroup(items: ComponentItem[]): GroupSummary {
  const summary: GroupSummary = { running: 0, off: 0, faulty: 0, unknown: {} };
  for (const item of items) {
    if (item.status === 'ok' || item.status === 'on') summary.running += 1;
    else if (item.status === 'off') summary.off += 1;
    else if (FAULT_STATUSES.has(item.status)) summary.faulty += 1;
    else {
      const status = item.status as UnknownStatus;
      summary.unknown[status] = (summary.unknown[status] ?? 0) + 1;
    }
  }
  return summary;
}

// Nhãn tổng của nhóm: "Không có lỗi" chỉ khi mọi thiết bị đã biết đang chạy hay đang tắt, còn lại nói lý do chưa biết
export type GroupVerdict = 'faulty' | 'allGood' | UnknownStatus | 'unknown';

export function groupVerdict(summary: GroupSummary): GroupVerdict {
  if (summary.faulty > 0) return 'faulty';
  const reasons = Object.keys(summary.unknown) as UnknownStatus[];
  if (reasons.length === 0) return 'allGood';
  return reasons.length === 1 ? reasons[0] : 'unknown';
}

// Chú thích có đếm thiết bị chưa biết không: chỉ bỏ khi nhãn tổng đã nói đúng lý do đó và nhóm không có gì khác
export function captionListsUnknown(summary: GroupSummary): boolean {
  const verdict = groupVerdict(summary);
  return verdict === 'faulty' || verdict === 'unknown' || summary.running + summary.off > 0;
}
