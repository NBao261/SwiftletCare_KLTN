import { Types } from 'mongoose'
import { Telemetry } from '@/models/telemetry.model'
import { Zone, IZone } from '@/models/houseZone.model'
import { Alert } from '@/models/alert.model'
import { createAlert, OPEN_STATUSES } from '@/services/alert.service'
import { assertZoneAccess } from '@/utils/farmAccess.util'
import { backtestMae, fitHolt, forecastHolt } from '@/utils/forecast.util'
import type { CurrentUser } from '@/types'

const BUCKET_MS = 5 * 60_000
const HISTORY_MS = 6 * 3600_000
export const HORIZON_STEPS = 12      // 12 × 5 phút = 60 phút
const MIN_POINTS = 24
const MAX_STALENESS_MS = 15 * 60_000 // Cũ hơn là thiết bị mất kết nối

type Metric = 'humidity' | 'temperature'
const METRIC_LABEL: Record<Metric, string> = { humidity: 'Độ ẩm', temperature: 'Nhiệt độ' }
const UNIT: Record<Metric, string> = { humidity: '%', temperature: '°C' }
const round1 = (v: number) => Math.round(v * 10) / 10

export interface MetricForecast {
  history: Array<{ timestamp: Date; value: number }>
  forecast: Array<{ timestamp: Date; value: number }>
  alpha: number
  beta: number
  // Đánh giá lùi trên 6 giờ qua
  mae30: number | null
  mae60: number | null
}

export interface PredictedBreach { metric: Metric; direction: 'above' | 'below'; limit: number; value: number; minutes_ahead: number }

// Số đo quyết cảnh báo dự báo, không cần người kiểm chứng (ALERT-FR-011)
export type ForecastOutcome = 'REACHED' | 'NOT_REACHED'
const OUTCOME_NOTE: Record<ForecastOutcome, string> = {
  REACHED: 'Số đo đã vượt ngưỡng: cảnh báo vượt ngưỡng tiếp nhận',
  NOT_REACHED: 'Dự báo không còn vượt ngưỡng',
}

export function forecastOutcome(predicted: PredictedBreach | undefined, current: Partial<Record<Metric, number>>): ForecastOutcome {
  const value = predicted ? current[predicted.metric] : undefined
  if (!predicted || value === undefined) return 'NOT_REACHED'
  return (predicted.direction === 'above' ? value > predicted.limit : value < predicted.limit) ? 'REACHED' : 'NOT_REACHED'
}

function forecastMetric(points: Array<{ timestamp: Date; value: number }>, metric: Metric): MetricForecast | null {
  if (points.length < MIN_POINTS) return null
  const values = points.map(p => p.value)
  const fit = fitHolt(values)
  if (!fit) return null
  const last = points[points.length - 1].timestamp.getTime()
  const clamp = (v: number) => (metric === 'humidity' ? Math.min(100, Math.max(0, v)) : v)
  return {
    history: points,
    forecast: forecastHolt(fit, HORIZON_STEPS).map((v, k) => ({ timestamp: new Date(last + (k + 1) * BUCKET_MS), value: round1(clamp(v)) })),
    alpha: fit.alpha,
    beta: fit.beta,
    mae30: backtestMae(values, 6, fit.alpha, fit.beta),
    mae60: backtestMae(values, HORIZON_STEPS, fit.alpha, fit.beta),
  }
}

export async function computeZoneForecast(zone: Pick<IZone, '_id' | 'thresholds'>, now = new Date()) {
  const rows = await Telemetry.aggregate<{ _id: Date; humidity: number | null; temperature: number | null }>([
    { $match: { zone_id: new Types.ObjectId(String(zone._id)), timestamp: { $gte: new Date(now.getTime() - HISTORY_MS), $lte: now } } },
    {
      $group: {
        _id: { $toDate: { $subtract: [{ $toLong: '$timestamp' }, { $mod: [{ $toLong: '$timestamp' }, BUCKET_MS] }] } },
        humidity: { $avg: '$humidity' },
        temperature: { $avg: '$temperature' },
      },
    },
    { $sort: { _id: 1 } },
  ])
  const fresh = rows.length > 0 && now.getTime() - rows[rows.length - 1]._id.getTime() <= MAX_STALENESS_MS
  const pointsOf = (m: Metric) => rows.filter(r => typeof r[m] === 'number').map(r => ({ timestamp: r._id, value: round1(r[m]!) }))

  const humidity = fresh ? forecastMetric(pointsOf('humidity'), 'humidity') : null
  const temperature = fresh ? forecastMetric(pointsOf('temperature'), 'temperature') : null

  // Đã vượt thì THRESHOLD_BREACH lo
  const t = zone.thresholds
  const limits: Record<Metric, { min: number; max: number }> = {
    humidity: { min: t.humidity_min, max: t.humidity_max },
    temperature: { min: t.temp_min, max: t.temp_max },
  }
  let predicted: PredictedBreach | null = null
  for (const [metric, fc] of [['humidity', humidity], ['temperature', temperature]] as Array<[Metric, MetricForecast | null]>) {
    if (!fc || predicted) continue
    const current = fc.history[fc.history.length - 1].value
    const { min, max } = limits[metric]
    if (current < min || current > max) continue
    const idx = fc.forecast.findIndex(p => p.value < min || p.value > max)
    if (idx < 0) continue
    const value = fc.forecast[idx].value
    predicted = { metric, direction: value > max ? 'above' : 'below', limit: value > max ? max : min, value, minutes_ahead: (idx + 1) * 5 }
  }

  return { horizonMinutes: HORIZON_STEPS * 5, bucketMinutes: BUCKET_MS / 60_000, humidity, temperature, thresholds: limits, predicted }
}

export async function getZoneForecast(user: CurrentUser, zoneId: string) {
  const { zone } = await assertZoneAccess(zoneId, user)
  return computeZoneForecast(zone)
}

// Tự đóng khi dự báo hết vượt (NOT_REACHED) hoặc số đo đã vượt thật (REACHED)
export async function scanForecastBreaches(now = new Date()): Promise<{ raised: number; resolved: number }> {
  const zoneIds = await Telemetry.distinct('zone_id', { timestamp: { $gte: new Date(now.getTime() - MAX_STALENESS_MS) } })
  const zones = await Zone.find({ _id: { $in: zoneIds } }).select('_id farm_id name thresholds').lean()
  let raised = 0
  let resolved = 0

  for (const zone of zones) {
    const { predicted, humidity, temperature } = await computeZoneForecast(zone, now)
    if (predicted) {
      const fc = predicted.metric === 'humidity' ? humidity : temperature
      const mae = fc?.mae60 !== null && fc?.mae60 !== undefined ? ` (sai số dự báo trung bình ±${round1(fc.mae60)}${UNIT[predicted.metric]})` : ''
      const alert = await createAlert({
        farmId: String(zone.farm_id), zoneId: String(zone._id),
        type: 'FORECAST_BREACH',
        title: `${METRIC_LABEL[predicted.metric]} tại ${zone.name} có thể sắp vượt ngưỡng`,
        message: `Dự báo khoảng ${predicted.minutes_ahead} phút nữa ${METRIC_LABEL[predicted.metric].toLowerCase()} ` +
          `${predicted.direction === 'above' ? 'lên' : 'xuống'} ${predicted.value}${UNIT[predicted.metric]} ` +
          `(ngưỡng ${predicted.limit}${UNIT[predicted.metric]})${mae}`,
        metadata: { predicted },
      })
      if (alert) raised++
    } else {
      const open = await Alert.find({ type: 'FORECAST_BREACH', zone_id: zone._id, status: { $in: OPEN_STATUSES } }).select('metadata').lean()
      const current: Partial<Record<Metric, number>> = {
        humidity: humidity?.history.at(-1)?.value, temperature: temperature?.history.at(-1)?.value,
      }
      for (const alert of open) {
        const outcome = forecastOutcome(alert.metadata?.predicted as PredictedBreach | undefined, current)
        const { modifiedCount } = await Alert.updateOne(
          { _id: alert._id, status: { $in: OPEN_STATUSES } },
          { $set: { status: 'RESOLVED', resolved_at: now, acknowledgement_note: OUTCOME_NOTE[outcome], 'metadata.outcome': outcome } },
        )
        resolved += modifiedCount
      }
    }
  }
  return { raised, resolved }
}
