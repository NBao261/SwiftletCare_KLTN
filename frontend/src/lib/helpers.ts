// SwiftletCare utility functions
import { intlLocale, t } from '@/i18n'
import { alertTypeDict } from '@/constants/enumLabels.i18n'
import type { Lang } from '@/stores/languageStore'
import type { Alert } from '@/types'

// Mức tín hiệu Wi-Fi theo RSSI (dBm): chung cho bảng thiết bị Farm Owner (key i18n `wifi.*`) và Admin
export function wifiQuality(rssi: number | undefined): 'excellent' | 'good' | 'fair' | 'weak' | undefined {
  if (rssi === undefined) return undefined
  if (rssi >= -55) return 'excellent'
  if (rssi >= -67) return 'good'
  if (rssi >= -75) return 'fair'
  return 'weak'
}

// Phiên bản firmware là số (2.4.11 → v2.4.11); camera báo tên model (yolov8n-swiftlet-v2) thì giữ nguyên
export const versionLabel = (version: string): string => (/^\d/.test(version) ? `v${version}` : version)

// Trang cuối của danh sách phân trang (ít nhất 1): lùi về khi thao tác làm trang đang xem rỗng
export function lastPage(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

// Format date to Vietnamese locale
export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

// Chỉ phần ngày/giờ riêng: dùng cho ô bảng 2 tầng (ngày đậm phía trên, giờ xám phía dưới)
export const formatDateOnly = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
export const formatTimeOnly = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })

const VN_HM = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })
const VN_DAY = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })

// Giờ:phút theo giờ VN (không giây)
export const formatHM = (date: string | Date) => VN_HM.format(new Date(date))

// "Hôm nay" / "Hôm qua" theo ngày VN, ngày cũ hơn thì dd/mm/yyyy
export function vnDayLabel(date: string | Date, now = new Date()) {
  const day = VN_DAY.format(new Date(date))
  if (day === VN_DAY.format(now)) return t('Hôm nay')
  if (day === VN_DAY.format(new Date(now.getTime() - 86_400_000))) return t('Hôm qua')
  return day
}

// "Hôm nay · 07:48" / "17/09/2026 · 18:24": cùng kiểu cột Thời gian của Nhật ký hệ thống
export const formatDayTime = (date: string | Date) => `${vnDayLabel(date)} · ${formatHM(date)}`

const VN_YEAR_MONTH =new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: 'numeric' })

// Theo giờ VN, không lệch theo múi giờ máy
export function vnYearMonth(date: string | Date): { year: number; month: number } {
  const parts = VN_YEAR_MONTH.formatToParts(new Date(date))
  const get = (type: 'year' | 'month') => Number(parts.find(p => p.type === type)?.value)
  return { year: get('year'), month: get('month') }
}

const RELATIVE_STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['second', 60], ['minute', 60], ['hour', 24], ['day', 7], ['week', 4.35], ['month', 12], ['year', Infinity],
]

// "5 phút trước", "hôm qua"...: tính theo đồng hồ máy người dùng. Máy chậm hơn máy chủ vài giây thì mốc vừa ghi
// nằm ở tương lai: ghi "bây giờ" thay vì "sau 3 giây nữa"
export function formatRelativeTime(iso: string, now = Date.now()) {
  let value = Math.min(0, (new Date(iso).getTime() - now) / 1000)
  for (const [unit, size] of RELATIVE_STEPS) {
    // Tạo theo ngôn ngữ đang chọn (VI/EN) mỗi lần gọi: không cache 1 locale cố định
    if (Math.abs(value) < size) return new Intl.RelativeTimeFormat(intlLocale(), { numeric: 'auto' }).format(Math.round(value), unit)
    value /= size
  }
  return formatDate(iso)
}

// Lấy 2 đơn vị lớn nhất: "3 giờ 20 phút"
export function formatDuration(ms: number): string {
  const minutes = Math.floor(Math.abs(ms) / 60_000)
  if (minutes < 1) return t('dưới 1 phút')
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60), m = minutes % 60
  if (d > 0) return h ? t('{{d}} ngày {{h}} giờ', { d, h }) : t('{{d}} ngày', { d })
  if (h > 0) return m ? t('{{h}} giờ {{m}} phút', { h, m }) : t('{{h}} giờ', { h })
  return t('{{m}} phút', { m })
}

// Format sensor value with unit
export const formatSensor = (value: number | undefined, unit: string, decimals = 1) =>
  value !== undefined ? `${value.toFixed(decimals)} ${unit}` : '--'

// Đơn vị theo chỉ số môi trường của cảnh báo (FE_Design: đơn vị không dịch)
export const ALERT_METRIC_UNIT: Record<string, string> = {
  temperature: '°C',
  humidity: '%',
  light_lux: 'lux',
  nh3_ppm: 'ppm',
  co2_ppm: 'ppm',
}

export interface AlertBreach {
  metric: string
  value: number
  limit: number
  unit: string
  direction: 'above' | 'below'
  startedAt?: string
}

// Ưu tiên details; cảnh báo cũ thì lấy chỉ số đầu của metadata.breaches
export function alertBreach(alert: Pick<Alert, 'details' | 'metadata'>): AlertBreach | undefined {
  const details = alert.details
  if (details?.metric && typeof details.observed === 'number' && typeof details.threshold === 'number') {
    return {
      metric: details.metric,
      value: details.observed,
      limit: details.threshold,
      unit: ALERT_METRIC_UNIT[details.metric] ?? '',
      direction: details.direction ?? 'above',
      startedAt: details.started_at,
    }
  }
  const breaches = alert.metadata?.breaches
  if (!Array.isArray(breaches)) return undefined
  const first = breaches.find((item): item is { metric: string; value: number; limit: number; direction?: string } =>
    typeof item === 'object' && item !== null && typeof item.metric === 'string' && typeof item.value === 'number' && typeof item.limit === 'number')
  if (!first) return undefined
  return {
    metric: first.metric,
    value: first.value,
    limit: first.limit,
    unit: ALERT_METRIC_UNIT[first.metric] ?? '',
    direction: first.direction === 'below' ? 'below' : 'above',
  }
}

// Format return rate
export const formatReturnRate = (rate: number) => `${rate.toFixed(1)}%`


// Tiêu đề backend ghép "{tên loại} tại {nơi}" bằng tiếng Việt: sang EN thì đổi phần tên loại, giữ tên nơi người dùng đặt.
// Tiêu đề khác mẫu (thiết bị tự gửi, câu riêng của job) giữ nguyên
export function localizeAlertTitle(alert: { title: string; type: string }, lang: Lang): string {
  const viLabel = (alertTypeDict.vi as Record<string, string | undefined>)[alert.type]
  const label = (alertTypeDict[lang] as Record<string, string | undefined>)[alert.type]
  if (lang === 'vi' || !viLabel || !label || !alert.title.startsWith(`${viLabel} tại `)) return alert.title
  return `${label} at ${alert.title.slice(viLabel.length + ' tại '.length)}`
}

// Phiếu sửa chữa backend đặt tên "Sửa chữa: {tiêu đề cảnh báo}" hoặc "Sửa chữa: {mục kiểm tra}": sang EN đổi phần cố định
export function localizeWorkOrderTitle(workOrder: { title: string; alert_type?: string | null }, lang: Lang): string {
  const prefix = 'Sửa chữa: '
  if (lang === 'vi' || !workOrder.title.startsWith(prefix)) return workOrder.title
  const rest = workOrder.title.slice(prefix.length)
  return `Repair: ${workOrder.alert_type ? localizeAlertTitle({ title: rest, type: workOrder.alert_type }, lang) : rest}`
}

// Cảm biến trên bus RS485, theo khoá firmware gửi (cùng khoá với màn Kiểm tra thiết bị)
const ALERT_SENSOR_LABEL: Record<string, string> = {
  sound: 'Tiếng ồn', co2: 'CO2', nh3: 'NH3', light: 'Ánh sáng', temperature: 'Nhiệt độ', humidity: 'Độ ẩm',
}

// Cảnh báo lỗi cảm biến nói cảm biến nào không trả lời; firmware trước 2.4.6 không gửi thì không có câu
export function alertSensorText(alert: Pick<Alert, 'type' | 'details'>): string | undefined {
  const sensors = alert.details?.sensors
  if ((alert.type !== 'SENSOR_FAULT' && alert.type !== 'RS485_BUS_FAILURE') || !sensors?.length) return undefined
  return t('Cảm biến không phản hồi: {{names}}', { names: sensors.map(key => t(ALERT_SENSOR_LABEL[key] ?? key)).join(', ') })
}
