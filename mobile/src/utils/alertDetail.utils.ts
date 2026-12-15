import type { Alert, AlertType, EvidenceTelemetrySample, ForecastMetric, PredictedBreach, RelayName, Thresholds } from '@/types'
import { readThresholdBreaches } from '@/utils/alert.utils'
import { getMetricLabel, getMetricUnit, getRelayLabel } from '@/utils/label.utils'
import { formatDecimal } from '@/utils/number.utils'
import type { SensorMetric } from '@/utils/threshold.utils'
import { t } from '@/utils/i18n.utils'

// Tên chỉ số trong metadata của backend → chỉ số của app
const BACKEND_METRICS: Record<string, SensorMetric> = {
  temperature: 'temperature',
  humidity: 'humidity',
  light_lux: 'light',
  light: 'light',
  nh3_ppm: 'nh3',
  co2_ppm: 'co2',
  sound_db: 'sound',
}
// Điều kiện tự đóng theo đúng code backend (alert.service, device.service, forecast, sensorAnomaly, birdCount)
const AUTO_CLOSE_TEXTS: Partial<Record<AlertType, string>> = {
  THRESHOLD_BREACH: 'Tự đóng khi số đo trở lại trong ngưỡng 5 phút',
  NOISE_ANOMALY: 'Tự đóng sau 60 phút không lặp lại',
  MISTING_INEFFECTIVE: 'Tự đóng sau 60 phút không lặp lại',
  NODE_OFFLINE: 'Tự đóng khi thiết bị kết nối lại',
  EDGE_AI_DEGRADED: 'Tự đóng khi camera kết nối lại',
  FORECAST_BREACH: 'Tự đóng khi số đo vượt ngưỡng hoặc dự báo không còn vượt',
  SENSOR_ANOMALY: 'Tự đóng khi dữ liệu cảm biến bình thường lại',
  LOW_RETURN_RATE: 'Tự đóng khi tỉ lệ về tổ trở lại trong giới hạn',
  MAINTENANCE_DUE: 'Đóng khi chủ trại xác nhận đã bảo trì (bộ đếm giờ chạy về 0)',
}
const ANOMALY_KIND_LABELS: Record<string, string> = {
  STUCK: 'Số đứng yên',
  SPIKE: 'Số nhảy vọt',
  DRIFT: 'Lệch giữa các thiết bị',
}
// Câu tự đóng của một loại; backend không tự đóng thì nói đóng khi sự cố được xử lý
export function getAutoCloseText(type: AlertType): string {
  return t(AUTO_CLOSE_TEXTS[type] ?? 'Đóng khi sự cố được xử lý')
}

// Kết quả của cảnh báo "Sắp vượt ngưỡng" khi tự đóng (ALERT-FR-011, G-41): số đo quyết, backend ghi metadata.outcome —
// REACHED số đo đã vượt ngưỡng (cảnh báo vượt ngưỡng tiếp quản), NOT_REACHED dự báo không còn vượt; chưa đóng thì null
export type ForecastOutcome = 'REACHED' | 'NOT_REACHED'

export function getForecastOutcome(alert: Pick<Alert, 'type' | 'metadata'>): ForecastOutcome | null {
  if (alert.type !== 'FORECAST_BREACH') return null
  const outcome = alert.metadata?.outcome
  return outcome === 'REACHED' || outcome === 'NOT_REACHED' ? outcome : null
}

export function getForecastOutcomeLabel(outcome: ForecastOutcome): string {
  return outcome === 'REACHED' ? t('Đã vượt ngưỡng như dự báo') : t('Không vượt ngưỡng')
}

// Chỉ số của cảnh báo "Sắp vượt ngưỡng" (metadata.predicted lúc tạo); không rõ thì độ ẩm, như web
export function getForecastMetric(alert: Pick<Alert, 'metadata'>): ForecastMetric {
  return asRecord(alert.metadata?.predicted)?.metric === 'temperature' ? 'temperature' : 'humidity'
}

// Câu nói dự báo mới nhất: còn vượt thì giá trị, số phút và ngưỡng; không còn vượt thì nói vậy
export function describeLatestForecast(metric: ForecastMetric, predicted: PredictedBreach | null): string {
  if (predicted?.metric !== metric) return t('Dự báo mới nhất không còn vượt ngưỡng trong 60 phút tới.')
  const values = {
    metric: getMetricLabel(metric).toLowerCase(),
    value: formatMetricValue(metric, predicted.value),
    minutes: predicted.minutes_ahead,
    limit: formatMetricValue(metric, predicted.limit),
  }
  return predicted.direction === 'above'
    ? t('Dự báo mới nhất: {metric} có thể lên {value} sau khoảng {minutes} phút (ngưỡng {limit}).', values)
    : t('Dự báo mới nhất: {metric} có thể xuống {value} sau khoảng {minutes} phút (ngưỡng {limit}).', values)
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}
function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}
// Số kèm đơn vị của một chỉ số, số lẻ gọn
function formatMetricValue(metric: SensorMetric, value: number): string {
  return `${formatDecimal(value, Number.isInteger(value) ? 0 : 1)}${getMetricUnit(metric)}`
}
// Nội dung riêng theo loại trong chi tiết (đặc tả §4) — chỉ từ metadata backend thật sự gửi; không có thì mảng rỗng
export function describeAlertDetail(alert: Alert): string[] {
  const metadata = alert.metadata
  const lines: string[] = []

  if (alert.type === 'THRESHOLD_BREACH') {
    for (const breach of readThresholdBreaches(metadata)) {
      const metricName = getMetricLabel(breach.metric)
      const value = formatMetricValue(breach.metric, breach.value)
      const limit = formatMetricValue(breach.metric, breach.limit)
      lines.push(
        breach.direction === 'below'
          ? t('{metric} {value}, dưới ngưỡng {limit}', { metric: metricName, value, limit })
          : t('{metric} {value}, vượt ngưỡng {limit}', { metric: metricName, value, limit }),
      )
      if (breach.metric === 'nh3' || breach.metric === 'co2') {
        lines.push(t('{metric}: giới hạn cảnh báo, không điều khiển quạt', { metric: metricName }))
      }
    }
  }

  if (alert.type === 'FORECAST_BREACH') {
    const predicted = asRecord(metadata?.predicted)
    const metric = BACKEND_METRICS[String(predicted?.metric)]
    const value = asNumber(predicted?.value)
    const limit = asNumber(predicted?.limit)
    const minutes = asNumber(predicted?.minutes_ahead)
    if (metric && value !== null && limit !== null && minutes !== null) {
      lines.push(
        t('Dự kiến {metric} {value} sau {minutes} phút, {direction} ngưỡng {limit}', {
          metric: getMetricLabel(metric),
          value: formatMetricValue(metric, value),
          minutes,
          direction: predicted?.direction === 'below' ? t('dưới') : t('vượt'),
          limit: formatMetricValue(metric, limit),
        }),
      )
    }
  }

  if (alert.type === 'SENSOR_ANOMALY') {
    const findings = Array.isArray(metadata?.findings) ? metadata.findings : []
    for (const finding of findings) {
      const record = asRecord(finding)
      if (!record) continue
      const metric = BACKEND_METRICS[String(record.metric)]
      const kind = t(ANOMALY_KIND_LABELS[String(record.kind)] ?? 'Bất thường')
      // Câu chi tiết đã nằm nguyên trong message (một phát hiện, backend ghi message bằng chính câu đó) thì không lặp lại
      const detail = typeof record.detail === 'string' && !alert.message.includes(record.detail) ? `: ${record.detail}` : ''
      lines.push(`${kind}${metric ? ` · ${getMetricLabel(metric)}` : ''}${detail}`)
    }
  }

  if (alert.type === 'UNEXPECTED_RESTART' && typeof metadata?.reset_reason === 'string') {
    lines.push(t('Lý do khởi động lại: {reason}', { reason: metadata.reset_reason }))
  }

  if (alert.type === 'MAINTENANCE_DUE') {
    const loads = Array.isArray(metadata?.loads) ? metadata.loads : []
    for (const load of loads) {
      const record = asRecord(load)
      const relay = record?.relay
      const hours = asNumber(record?.hours)
      const switches = asNumber(record?.switches)
      if (!record || typeof relay !== 'string' || hours === null || switches === null) continue
      lines.push(
        t('{relay}: {hours} giờ chạy (giới hạn {limitHours}), {switches} lần đóng ngắt (giới hạn {limitSwitches})', {
          relay: getRelayLabel(relay as RelayName),
          hours: formatDecimal(hours, 1),
          limitHours: asNumber(record.limit_hours) === null ? '_' : formatDecimal(record.limit_hours as number),
          switches: formatDecimal(switches),
          limitSwitches: asNumber(record.limit_switches) === null ? '_' : formatDecimal(record.limit_switches as number),
        }),
      )
    }
  }

  if (alert.type === 'LOW_RETURN_RATE') {
    const rate = asNumber(metadata?.return_rate)
    const average = asNumber(metadata?.avg)
    const drop = asNumber(metadata?.drop_pct)
    const limit = asNumber(metadata?.limit)
    if (rate !== null && average !== null) {
      lines.push(
        t('Ngày {date}: tỉ lệ về tổ {rate}%, trung bình các ngày trước {average}%', {
          date: typeof metadata?.session_date === 'string' ? metadata.session_date : '_',
          rate: formatDecimal(rate, 1),
          average: formatDecimal(average, 1),
        }),
      )
    }
    if (drop !== null && limit !== null) {
      lines.push(t('Giảm {drop}%, giới hạn cho phép {limit}%', { drop: formatDecimal(drop, 1), limit: formatDecimal(limit, 1) }))
    }
  }

  return lines
}
// Cảnh báo môi trường: chủ trại có thể mở điều khiển tay của khu vực (ENV-FR-016)
export function isEnvironmentAlert(alert: Pick<Alert, 'type' | 'zone_id'>): boolean {
  return Boolean(alert.zone_id) && ['THRESHOLD_BREACH', 'FORECAST_BREACH', 'MISTING_INEFFECTIVE'].includes(alert.type)
}
// Một mục trong lịch sử xử lý của cảnh báo
export interface AlertTimelineEntry {
  key: string
  at: string
  actor: string
  action: string
  note?: string
}
// Người kết luận: tên backend populate; thiếu tên thì gọi theo vai trò (farm chưa có chuyên gia thì chủ trại kết luận, BR-22)
export function getVerdictActorName(verdict: NonNullable<Alert['expert_verdict']>): string {
  return verdict.by?.full_name ?? (verdict.role === 'FARM_OWNER' ? t('Chủ trại') : t('Chuyên gia'))
}
// Lịch sử xử lý của một cảnh báo theo thời gian, cũ trước: hệ thống tạo → nhắc lại → kết luận → xác nhận → đóng.
// Chỉ dựng từ trường cảnh báo backend trả; expert_verdict chỉ giữ lần kết luận mới nhất. Tên người xác nhận đi kèm cảnh báo
// (acknowledged_by), không tra theo thành viên farm: kỹ thuật viên và chuyên gia không đọc được tên thành viên
export function buildAlertTimeline(alert: Alert): AlertTimelineEntry[] {
  const system = t('Hệ thống')
  const verdict = alert.expert_verdict
  const entries: AlertTimelineEntry[] = [{ key: 'created', at: alert.created_at, actor: system, action: t('Tạo cảnh báo') }]

  if (alert.renotified_at) {
    entries.push({ key: 'renotified', at: alert.renotified_at, actor: system, action: t('Nhắc lại vì chưa ai xác nhận') })
  }
  if (verdict) {
    entries.push({
      key: 'verdict',
      at: verdict.at,
      actor: getVerdictActorName(verdict),
      action: verdict.result === 'CONFIRMED' ? t('Kết luận: cảnh báo đúng') : t('Kết luận: bác bỏ cảnh báo'),
      ...(verdict.note ? { note: verdict.note } : {}),
    })
    if (alert.status === 'DISMISSED' && verdict.result === 'REJECTED') {
      entries.push({ key: 'dismissed', at: verdict.at, actor: getVerdictActorName(verdict), action: t('Đóng vì bị bác bỏ') })
    }
  }
  // acknowledgement_note là ghi chú của chủ trại khi xác nhận, hoặc lý do hệ thống ghi khi tự đóng
  if (alert.acknowledged_at) {
    entries.push({
      key: 'acknowledged',
      at: alert.acknowledged_at,
      actor: alert.acknowledged_by?.full_name ?? t('Chủ trại'),
      action: t('Xác nhận'),
      ...(alert.acknowledgement_note ? { note: alert.acknowledgement_note } : {}),
    })
  }
  if (alert.status === 'RESOLVED' && alert.resolved_at) {
    entries.push({
      key: 'resolved',
      at: alert.resolved_at,
      actor: system,
      action: t('Đóng cảnh báo'),
      ...(!alert.acknowledged_at && alert.acknowledgement_note ? { note: alert.acknowledgement_note } : {}),
    })
  }

  // sort ổn định: hai mục cùng thời điểm giữ thứ tự thêm (kết luận trước "đóng vì bị bác bỏ", xác nhận trước "đóng")
  return entries.sort((first, second) => Date.parse(first.at) - Date.parse(second.at))
}
// Chỉ số có trong mẫu bằng chứng (api-spec AlertEvidence.telemetry — không có ánh sáng), theo thứ tự hiện
export type EvidenceMetric = Exclude<SensorMetric, 'light'>
export const EVIDENCE_METRICS: readonly EvidenceMetric[] = ['temperature', 'humidity', 'nh3', 'co2', 'sound']
// Trường của mẫu bằng chứng ứng với từng chỉ số; thiếu thì null (không vẽ về 0)
export function readEvidenceMetric(sample: EvidenceTelemetrySample, metric: EvidenceMetric): number | null {
  const values: Record<EvidenceMetric, number | null | undefined> = {
    temperature: sample.temperature,
    humidity: sample.humidity,
    nh3: sample.nh3_ppm,
    co2: sample.co2_ppm,
    sound: sample.sound_db,
  }
  const value = values[metric]
  return typeof value === 'number' ? value : null
}
// Chỉ số chính cảnh báo nhắc tới: vượt ngưỡng (số đo vượt), dự báo vượt ngưỡng, cảm biến bất thường (chỉ số lệch), tiếng ồn lạ
function getAlertNamedMetrics(alert: Pick<Alert, 'type' | 'metadata'>): SensorMetric[] {
  const metadata = alert.metadata
  if (alert.type === 'NOISE_ANOMALY') return ['sound']
  if (alert.type === 'THRESHOLD_BREACH') return readThresholdBreaches(metadata).map(breach => breach.metric)
  if (alert.type === 'FORECAST_BREACH') {
    const metric = BACKEND_METRICS[String(asRecord(metadata?.predicted)?.metric)]
    return metric ? [metric] : []
  }
  if (alert.type === 'SENSOR_ANOMALY') {
    const findings = Array.isArray(metadata?.findings) ? metadata.findings : []
    return findings.flatMap(finding => {
      const metric = BACKEND_METRICS[String(asRecord(finding)?.metric)]
      return metric ? [metric] : []
    })
  }
  return []
}
// Khoảng ngưỡng của Zone cho một chỉ số; tiếng ồn không có ngưỡng (THREAT-FR-005)
function getThresholdRange(metric: EvidenceMetric, thresholds: Partial<Thresholds>): { min?: number; max?: number } | null {
  if (metric === 'temperature') return { min: thresholds.temp_min, max: thresholds.temp_max }
  if (metric === 'humidity') return { min: thresholds.humidity_min, max: thresholds.humidity_max }
  if (metric === 'nh3') return { max: thresholds.nh3_max }
  if (metric === 'co2') return { max: thresholds.co2_max }
  return null
}
// Chỉ số cần vẽ trong bằng chứng ±30 phút: chỉ số chính cảnh báo nhắc tới, và chỉ số có số đo ra ngoài ngưỡng của Zone trong khoảng
// đó — không vẽ cả 5 biểu đồ khi chỉ một chỉ số có vấn đề
export function getEvidenceMetrics(
  alert: Pick<Alert, 'type' | 'metadata'>,
  samples: readonly EvidenceTelemetrySample[],
  thresholds: Partial<Thresholds> | undefined,
): EvidenceMetric[] {
  const named = new Set(getAlertNamedMetrics(alert))
  return EVIDENCE_METRICS.filter(metric => {
    if (named.has(metric)) return true
    const range = thresholds ? getThresholdRange(metric, thresholds) : null
    if (!range) return false
    return samples.some(sample => {
      const value = readEvidenceMetric(sample, metric)
      if (value === null) return false
      return (range.min !== undefined && value < range.min) || (range.max !== undefined && value > range.max)
    })
  })
}
// Chỉ số cảm biến mà cảnh báo nói tới, để khối bằng chứng chỉ vẽ biểu đồ của chỉ số đó thay vì đủ mọi cảm biến (như web): tiếng ồn
// là âm thanh, vượt ngưỡng là các chỉ số vượt, dự báo vượt ngưỡng là chỉ số được dự báo, dữ liệu bất thường là các chỉ số có phát
// hiện. Không đọc được chỉ số nào từ metadata thì null (khối bằng chứng vẽ đủ như cũ)
export function getAlertMetrics(alert: Alert): SensorMetric[] | null {
  const metadata = alert.metadata
  let metrics: SensorMetric[] = []
  if (alert.type === 'NOISE_ANOMALY') metrics = ['sound']
  if (alert.type === 'THRESHOLD_BREACH') metrics = readThresholdBreaches(metadata).map(breach => breach.metric)
  if (alert.type === 'FORECAST_BREACH') {
    const metric = BACKEND_METRICS[String(asRecord(metadata?.predicted)?.metric)]
    if (metric) metrics = [metric]
  }
  if (alert.type === 'SENSOR_ANOMALY') {
    const findings = Array.isArray(metadata?.findings) ? metadata.findings : []
    for (const finding of findings) {
      const metric = BACKEND_METRICS[String(asRecord(finding)?.metric)]
      if (metric) metrics.push(metric)
    }
  }
  const unique = [...new Set(metrics)]
  return unique.length > 0 ? unique : null
}
