import { Alert, OPEN_ALERT_STATUSES } from '@/models/alert.model'
import { SensorNode } from '@/models/device.model'
import { RelayEvent, type RelayEventCause, type RelayEventRelay } from '@/models/relayEvent.model'
import { RelayOverrideLog } from '@/models/relayOverrideLog.model'
import { DEVICE_CONFIRM_GRACE_MS } from '@/services/relayOverrideLog.service'
import { User } from '@/models/user.model'
import { RELAY_SERVICE_LIMITS } from '@/services/relayUsage.service'
import { BadRequestError } from '@/utils/appError.util'
import { assertZoneAccess } from '@/utils/farmAccess.util'
import { paginate } from '@/utils/helpers.util'
import { parsePeriodParam } from '@/utils/period.util'
import type { CurrentUser } from '@/types'
import { Telemetry } from '@/models/telemetry.model'
import { WeatherCompensation } from '@/models/weatherCompensation.model'
import { Zone } from '@/models/houseZone.model'
import logger from '@/utils/logger.util'

// Bộ điều khiển dùng số đo cuối tối đa 2 chu kỳ rồi tắt phun và quạt
export const SAFE_STATE_AFTER_MS = 20_000
const CLIMATE_FIELDS = ['temperature', 'humidity'] as const
// Hạn mức đóng cắt mỗi ngày = số lần đóng cắt định mức / tuổi thọ mục tiêu
export const RELAY_TARGET_LIFE_DAYS = 365
const MAX_RANGE_MS = 7 * 24 * 60 * 60_000
const DEFAULT_RANGE_MS = 24 * 60 * 60_000
const HOUR_MS = 60 * 60_000
// overrideExpiry.job chạy mỗi phút
const EXPIRY_JOB_PERIOD_MS = 60_000

export const switchingBudgetPerDay = (relay: RelayEventRelay): number | null =>
  relay === 'speaker' ? null : Math.round(RELAY_SERVICE_LIMITS[relay].switches / RELAY_TARGET_LIFE_DAYS)

export interface RelayChange {
  relay: RelayEventRelay
  state: boolean
  mode: 'AUTO' | 'MANUAL'
  // relay vừa rời chế độ tay ở tin này, do thiết bị tự hết hạn (backend trả về tự động thì DB đã là AUTO trước tin này)
  leftManual: boolean
}

type Sample = { timestamp: Date; temperature?: number; humidity?: number; misting_pct?: number; ventilation_pct?: number; stale_fields?: string[] }

function safeState(sample: Sample | null, at: Date): boolean {
  if (!sample || at.getTime() - sample.timestamp.getTime() > SAFE_STATE_AFTER_MS) return true
  return CLIMATE_FIELDS.some(field => sample[field] === undefined || sample.stale_fields?.includes(field))
}

// Gọi sau khi lưu trạng thái relay mới. Không throw: nhật ký không được làm hỏng việc nhận trạng thái
export async function logRelayChanges(node: { _id: unknown; zone_id: unknown }, changes: RelayChange[], at = new Date()): Promise<void> {
  if (changes.length === 0) return
  try {
    const autoRelays = changes.filter(c => c.mode === 'AUTO' && !c.leftManual).map(c => c.relay)
    const [sample, overrides, latch, compensation, justEnded] = await Promise.all([
      Telemetry.findOne({ node_id: node._id }).sort({ timestamp: -1 })
        .select('timestamp temperature humidity misting_pct ventilation_pct stale_fields').lean<Sample>(),
      changes.some(c => c.mode === 'MANUAL')
        ? RelayOverrideLog.find({ node_id: node._id, ended_at: null }).select('relay').lean() : [],
      changes.some(c => c.relay === 'misting' && !c.state)
        ? Alert.exists({ node_id: node._id, type: 'MISTING_INEFFECTIVE', status: { $in: OPEN_ALERT_STATUSES } }) : null,
      changes.some(c => c.relay === 'misting') ? compensationInForce(node.zone_id, at) : 0,
      // Người dùng trả về tự động hoặc job hết hạn đã đóng log và đặt AUTO trước khi thiết bị báo lại trong hạn xác nhận
      autoRelays.length > 0
        ? RelayOverrideLog.find({
          node_id: node._id, relay: { $in: autoRelays },
          // Job hết hạn chạy mỗi phút mà ghi ended_at là giờ hết hạn: lệnh trả về có thể đi muộn thêm tới 1 phút
          $or: [
            { ended_at: { $gte: new Date(at.getTime() - DEVICE_CONFIRM_GRACE_MS) } },
            { end_reason: 'EXPIRED', ended_at: { $gte: new Date(at.getTime() - DEVICE_CONFIRM_GRACE_MS - EXPIRY_JOB_PERIOD_MS) } },
          ],
        })
          .select('relay').lean()
        : [],
    ])
    const overrideOf = new Map(overrides.map(o => [o.relay, o._id]))
    const endedNow = new Set(justEnded.map(o => o.relay))
    const rows = changes.map(change => {
      const climate = change.relay !== 'speaker'
      let cause: RelayEventCause = 'AUTO'
      if (change.mode === 'MANUAL') cause = 'MANUAL'
      else if (change.leftManual || endedNow.has(change.relay)) cause = 'OVERRIDE_END'
      else if (climate && safeState(sample, at)) cause = 'SAFE_STATE'
      else if (change.relay === 'misting' && !change.state && latch) cause = 'MISTING_LATCH'
      const demand = change.relay === 'misting' ? sample?.misting_pct : change.relay === 'ventilation' ? sample?.ventilation_pct : undefined
      return {
        node_id: node._id, zone_id: node.zone_id, at, relay: change.relay, state: change.state, mode: change.mode, cause,
        ...(cause === 'MANUAL' && { override_log_id: overrideOf.get(change.relay) }),
        // Số đo và nhu cầu chỉ có nghĩa với quyết định tự động
        ...(cause === 'AUTO' && climate && {
          temperature: sample?.temperature, humidity: sample?.humidity, demand_pct: demand,
          ...(change.relay === 'misting' && { compensation_pct: compensation }),
        }),
      }
    })
    // Tin lặp cùng mili giây: index unique bỏ dòng trùng, dòng khác vẫn ghi
    await RelayEvent.insertMany(rows, { ordered: false })
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return
    logger.warn('Ghi nhật ký relay thất bại', { err, nodeId: String(node._id) })
  }
}

// Offset phun sương do thời tiết đang có hiệu lực ở nhà của Zone. Job chạy mỗi giờ và chỉ lưu offset khác 0,
// nên bản ghi cũ hơn 1 giờ đã bị lần chạy sau (có thể là 0) thay
async function compensationInForce(zoneId: unknown, at: Date): Promise<number> {
  const zone = await Zone.findById(zoneId).select('house_id').lean()
  if (!zone) return 0
  const latest = await WeatherCompensation.findOne({
    house_id: zone.house_id, sent_at: { $lte: at, $gt: new Date(at.getTime() - 60 * 60_000) }, expires_at: { $gt: at },
  }).sort({ sent_at: -1 }).select('offset_pct').lean()
  return latest?.offset_pct ?? 0
}

export interface RelayLogQuery {
  zoneId: string
  from?: string
  to?: string
  relay?: RelayEventRelay
  cause?: RelayEventCause
  page?: string | number
  limit?: string | number
}

function rangeOf(query: { from?: string; to?: string }): { from: Date; to: Date } {
  const to = parsePeriodParam(query.to) ?? new Date()
  const from = parsePeriodParam(query.from) ?? new Date(to.getTime() - DEFAULT_RANGE_MS)
  if (from >= to) throw BadRequestError('from phải trước to')
  if (to.getTime() - from.getTime() > MAX_RANGE_MS) throw BadRequestError('Mỗi lần xem tối đa 7 ngày')
  return { from, to }
}

export interface RelayLogRow {
  _id: unknown
  node_id: unknown
  device_id: string | null
  at: Date
  relay: RelayEventRelay
  state: boolean
  mode: 'AUTO' | 'MANUAL'
  cause: RelayEventCause
  temperature?: number
  humidity?: number
  demand_pct?: number
  compensation_pct?: number
  override: { by_name: string | null; expires_at: Date } | null
}

export async function listRelayLog(user: CurrentUser, query: RelayLogQuery): Promise<{ records: RelayLogRow[]; total: number; page: number; limit: number }> {
  const { zone } = await assertZoneAccess(query.zoneId, user)
  const { from, to } = rangeOf(query)
  const filter = {
    zone_id: zone._id, at: { $gte: from, $lt: to },
    ...(query.relay && { relay: query.relay }), ...(query.cause && { cause: query.cause }),
  }
  const { page, skip, limit } = paginate(query.page, query.limit)
  const [rows, total] = await Promise.all([
    RelayEvent.find(filter).sort({ at: -1 }).skip(skip).limit(limit).lean(),
    RelayEvent.countDocuments(filter),
  ])
  const [nodes, overrides] = await Promise.all([
    SensorNode.find({ _id: { $in: rows.map(r => r.node_id) } }).select('device_id').lean(),
    RelayOverrideLog.find({ _id: { $in: rows.map(r => r.override_log_id).filter(Boolean) } }).select('started_by expires_at').lean(),
  ])
  const users = await User.find({ _id: { $in: overrides.map(o => o.started_by) } }).select('full_name').lean()
  const deviceId = new Map(nodes.map(n => [String(n._id), n.device_id]))
  const userName = new Map(users.map(u => [String(u._id), u.full_name]))
  const override = new Map(overrides.map(o => [String(o._id), { by_name: userName.get(String(o.started_by)) ?? null, expires_at: o.expires_at }]))
  const records = rows.map(({ override_log_id: overrideId, zone_id: _zoneId, ...row }) => ({
    ...row,
    device_id: deviceId.get(String(row.node_id)) ?? null,
    override: overrideId ? override.get(String(overrideId)) ?? null : null,
  }))
  return { records, total, page, limit }
}

// Tự động tính vào hạn mức; tay và bị ép (an toàn, chốt ngừng phun) chỉ để xem
export async function relayLogHourly(user: CurrentUser, query: { zoneId: string; from?: string; to?: string }) {
  const { zone } = await assertZoneAccess(query.zoneId, user)
  const { from, to } = rangeOf(query)
  const [groups, nodes] = await Promise.all([
    RelayEvent.aggregate<{ _id: { hour: Date; relay: RelayEventRelay; cause: RelayEventCause }; count: number }>([
      { $match: { zone_id: zone._id, at: { $gte: from, $lt: to } } },
      { $group: {
        _id: { hour: { $toDate: { $subtract: [{ $toLong: '$at' }, { $mod: [{ $toLong: '$at' }, HOUR_MS] }] } }, relay: '$relay', cause: '$cause' },
        count: { $sum: 1 },
      } },
    ]),
    SensorNode.find({ zone_id: zone._id }).select('device_id').lean(),
  ])
  const hours = new Map<string, { hour: Date; relay: RelayEventRelay; auto: number; manual: number; forced: number }>()
  for (const { _id: key, count } of groups) {
    const id = `${key.hour.getTime()}|${key.relay}`
    const entry = hours.get(id) ?? { hour: key.hour, relay: key.relay, auto: 0, manual: 0, forced: 0 }
    if (key.cause === 'AUTO') entry.auto += count
    else if (key.cause === 'MANUAL' || key.cause === 'OVERRIDE_END') entry.manual += count
    else entry.forced += count
    hours.set(id, entry)
  }
  // Giờ mất kết nối: không có tin trạng thái relay nên không có dòng nào, hiện riêng để không đọc nhầm là không đóng cắt
  const offline = await Alert.find({
    type: 'NODE_OFFLINE', node_id: { $in: nodes.map(n => n._id) }, created_at: { $lt: to },
    $or: [{ resolved_at: null }, { resolved_at: { $gt: from } }],
  }).select('node_id created_at resolved_at').sort({ created_at: 1 }).lean()
  const deviceId = new Map(nodes.map(n => [String(n._id), n.device_id]))
  return {
    from, to,
    budget_per_day: { misting: switchingBudgetPerDay('misting'), ventilation: switchingBudgetPerDay('ventilation') },
    hours: [...hours.values()].sort((a, b) => a.hour.getTime() - b.hour.getTime() || a.relay.localeCompare(b.relay)),
    offline: offline.map(a => ({
      device_id: deviceId.get(String(a.node_id)) ?? null, from: a.created_at, to: a.resolved_at ?? null,
    })),
  }
}
