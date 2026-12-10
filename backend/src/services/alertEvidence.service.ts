import { Types } from 'mongoose'
import { Alert, IAlert } from '@/models/alert.model'
import { CameraNode, IN_SERVICE } from '@/models/device.model'
import { House, Zone } from '@/models/houseZone.model'
import { Telemetry } from '@/models/telemetry.model'
import {
  ALERT_PEOPLE_POPULATE, DEVICE_ALERT_TYPES, INFERRED_ALERT_TYPES, OPEN_STATUSES, getAlert, presentOnsiteChecks,
} from '@/services/alert.service'
import { inRangeSum, pct } from '@/services/analytics.service'
import { sumHouseBuckets } from '@/services/birdCount.service'
import { BadRequestError } from '@/utils/appError.util'
import { scheduleOn, vnDateOf, windowInterval, windowsOn } from '@/utils/countingSchedule.util'
import type { CurrentUser } from '@/types'

export const EVIDENCE_WINDOW_MS = 30 * 60 * 1000
const EARLIER_VERDICTS_LIMIT = 10
const DAY_MS = 86_400_000
const VN_OFFSET_MS = 7 * 3600_000

// Không có mẫu là missing, không phải 0
type Source<K extends string, T> = { status: 'ok' | 'missing' } & Record<K, T[]>
const source = <K extends string, T>(key: K, rows: T[]): Source<K, T> =>
  ({ status: rows.length > 0 ? 'ok' : 'missing', [key]: rows }) as Source<K, T>

function vnDayRange(date: string): { from: Date; to: Date } {
  const from = new Date(new Date(`${date}T00:00:00Z`).getTime() - VN_OFFSET_MS)
  return { from, to: new Date(from.getTime() + DAY_MS) }
}

async function earlierVerdicts(alert: IAlert) {
  return Alert.find({
    _id: { $ne: alert._id },
    type: alert.type,
    ...(alert.zone_id ? { zone_id: alert.zone_id } : { house_id: alert.house_id }),
    'expert_verdict.result': { $exists: true },
    created_at: { $lt: alert.created_at },
  }).sort({ created_at: -1 }).limit(EARLIER_VERDICTS_LIMIT).populate(ALERT_PEOPLE_POPULATE).lean()
}

// Phiên đếm đã ghi của nhà chứa lúc cảnh báo (phiên chiều khi xét tỷ lệ chim về); có thể đã bị xoá, trang xem lại báo thiếu
async function sessionRecording(houseId: unknown, at: Date, eveningOf?: string) {
  if (!houseId) return null
  const house = await House.findById(houseId).select('farm_id counting_schedule_history').lean()
  if (!house) return null
  const date = eveningOf ?? vnDateOf(at)
  const windows = windowsOn(scheduleOn(house.counting_schedule_history, date), date)
  const sessions = [['MORNING_EXIT', windows.morning], ['EVENING_ENTRY', windows.evening]] as const
  let picked: { session: (typeof sessions)[number][0]; at: Date } | null = null
  for (const [session, window] of sessions) {
    const { start, end } = windowInterval(date, window)
    if (eveningOf && session === 'EVENING_ENTRY') picked = { session, at: start }
    else if (!eveningOf && at >= start && at < end) picked = { session, at }
    if (picked) break
  }
  if (!picked) return null
  // Camera lắp ở nhà vào lúc đó: camera gỡ sau đó vẫn mở đúng bản ghi, camera lắp sau thì không có phần này
  const camera = await CameraNode.findOne({
    house_id: houseId, registered_at: { $lte: picked.at }, $or: [IN_SERVICE, { decommissioned_at: { $gt: picked.at } }],
  }).sort({ _id: 1 }).select('_id').lean()
  if (!camera) return null
  return {
    farm_id: String(house.farm_id), house_id: String(house._id), camera_node_id: String(camera._id), date,
    session: picked.session, at: picked.at.toISOString(),
  }
}

// chỉ trình bày, không kết luận. Quyền như getAlert
export async function getAlertEvidence(alertId: string, user: CurrentUser) {
  const alert = await getAlert(alertId, user)
  if (!INFERRED_ALERT_TYPES.includes(alert.type)) {
    throw BadRequestError(`Chỉ cảnh báo suy luận có bằng chứng (${INFERRED_ALERT_TYPES.join(', ')})`)
  }
  const base = {
    alert_id: String(alert._id), type: alert.type, earlier_verdicts: await earlierVerdicts(alert),
    onsite_checks: await presentOnsiteChecks(alert),
  }

  if (alert.type === 'LOW_RETURN_RATE') {
    const sessionDate = (alert.metadata?.session_date as string | undefined) ?? new Date(alert.created_at.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10)
    const window = vnDayRange(sessionDate)
    const zones = await Zone.find({ house_id: alert.house_id }).select('name thresholds').lean()
    const zoneIds = zones.map(z => z._id)

    const zonesInRange = await Promise.all(zones.map(async zone => {
      const t = zone.thresholds
      const [row] = await Telemetry.aggregate<{ temperatureCount: number; temperatureInRange: number; humidityCount: number; humidityInRange: number }>([
        { $match: { zone_id: zone._id, timestamp: { $gte: window.from, $lt: window.to } } },
        {
          $group: {
            _id: null,
            temperatureCount: { $sum: { $cond: [{ $isNumber: '$temperature' }, 1, 0] } },
            temperatureInRange: inRangeSum('$temperature', t.temp_min, t.temp_max),
            humidityCount: { $sum: { $cond: [{ $isNumber: '$humidity' }, 1, 0] } },
            humidityInRange: inRangeSum('$humidity', t.humidity_min, t.humidity_max),
          },
        },
      ])
      const hasData = !!row && (row.temperatureCount > 0 || row.humidityCount > 0)
      return {
        zone_id: String(zone._id), name: zone.name, status: hasData ? 'ok' : 'missing',
        temp_in_range_pct: row ? pct(row.temperatureInRange, row.temperatureCount) : null,
        humidity_in_range_pct: row ? pct(row.humidityInRange, row.humidityCount) : null,
      }
    }))
    const inDay = { created_at: { $gte: window.from, $lt: window.to } }
    const [noiseAlerts, deviceAlerts] = await Promise.all([
      Alert.find({ type: 'NOISE_ANOMALY', zone_id: { $in: zoneIds }, ...inDay }).sort({ created_at: 1 })
        .populate(ALERT_PEOPLE_POPULATE).lean(),
      Alert.find({
        type: { $in: DEVICE_ALERT_TYPES }, $or: [{ zone_id: { $in: zoneIds } }, { house_id: alert.house_id }], ...inDay,
      }).sort({ created_at: 1 }).populate(ALERT_PEOPLE_POPULATE).lean(),
    ])
    return {
      ...base, window, zones_in_range: zonesInRange, noise_alerts: noiseAlerts, device_alerts: deviceAlerts,
      recording: await sessionRecording(alert.house_id, alert.created_at, sessionDate),
    }
  }

  const window = {
    from: new Date(alert.created_at.getTime() - EVIDENCE_WINDOW_MS),
    to: new Date(alert.created_at.getTime() + EVIDENCE_WINDOW_MS),
  }
  const zone = alert.zone_id ? await Zone.findById(alert.zone_id).select('house_id').lean() : null
  // Số chim và video chỉ đối chiếu được với tiếng ồn: đàn chim có phản ứng không (ALERT-FR-014)
  const withFlock = alert.type === 'NOISE_ANOMALY'
  const [samples, buckets, deviceAlerts] = await Promise.all([
    zone
      ? Telemetry.find({ zone_id: zone._id, timestamp: { $gte: window.from, $lte: window.to } })
        .select('-_id timestamp temperature humidity nh3_ppm co2_ppm sound_db').sort({ timestamp: 1 }).lean()
      : [],
    zone && withFlock ? sumHouseBuckets(zone.house_id, window.from, window.to) : [],
    zone
      ? Alert.find({ zone_id: new Types.ObjectId(String(zone._id)), type: { $in: DEVICE_ALERT_TYPES }, status: { $in: OPEN_STATUSES } })
        .sort({ created_at: -1 }).populate(ALERT_PEOPLE_POPULATE).lean()
      : [],
  ])
  return {
    ...base, window,
    telemetry: source('samples', samples),
    ...(withFlock && { bird_counts: source('buckets', buckets) }),
    device_alerts: deviceAlerts,
    recording: zone && withFlock ? await sessionRecording(zone.house_id, alert.created_at) : null,
  }
}
