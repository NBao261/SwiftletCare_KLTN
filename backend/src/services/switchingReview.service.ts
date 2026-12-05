import { Types } from 'mongoose'
import { Alert } from '@/models/alert.model'
import { CoefficientProposal } from '@/models/coefficientProposal.model'
import { IN_SERVICE, SensorNode } from '@/models/device.model'
import { Farm } from '@/models/farm.model'
import { House, Zone, type IZone } from '@/models/houseZone.model'
import { ParameterReview, type FalseAlertEvidence } from '@/models/parameterReview.model'
import { RelayEvent, type RelayEventCause, RELAY_EVENT_CAUSES } from '@/models/relayEvent.model'
import { WorkOrder } from '@/models/workOrder.model'
import { openSwitchingProposal } from '@/services/coefficientProposal.service'
import { GROUP_LABEL, proposeParameterChange } from '@/services/parameterReview.service'
import { switchingBudgetPerDay } from '@/services/relayEvent.service'
import { suggestTuning } from '@/services/tuningSuggestion.service'
import { BadRequestError } from '@/utils/appError.util'
import { vnDateOf } from '@/utils/countingSchedule.util'
import { assertZoneAccess } from '@/utils/farmAccess.util'
import { SHORT_CYCLE_SEC } from '@/utils/fuzzyModel.util'
import logger from '@/utils/logger.util'
import type { AlertType, CurrentUser } from '@/types'

const DAY_MS = 86_400_000
// Relay do điều khiển mờ đóng cắt; loa chạy theo lịch, không có hạn mức
const REVIEWED_RELAYS = ['misting', 'ventilation'] as const
type ReviewedRelay = typeof REVIEWED_RELAYS[number]

export const FALSE_ALERT_WINDOW_DAYS = 14
export const FALSE_ALERT_MIN_COUNT = 5
export const FALSE_ALERT_MIN_SHARE = 0.5

const dayRange = (date: string) => {
  const from = new Date(`${date}T00:00:00+07:00`)
  return { from, to: new Date(from.getTime() + DAY_MS) }
}

export interface RelayDayReview {
  node_id: Types.ObjectId
  device_id: string | null
  relay: ReviewedRelay
  switches: number
  by_cause: Record<RelayEventCause, number>
  auto_switches: number
  budget: number
  over_budget: boolean
  on_sec: number
  short_cycles: number
}

// Tính lại từ relayevents, không lưu. Chỉ dòng AUTO tính vào hạn mức; chu kỳ ngắn là hai lần đổi AUTO liền nhau của một relay cách nhau dưới SHORT_CYCLE_SEC
export async function reviewZoneDay(zoneId: Types.ObjectId, date: string, now = new Date()) {
  const { from, to } = dayRange(date)
  const end = to < now ? to : now
  const [events, priors, nodes] = await Promise.all([
    RelayEvent.find({ zone_id: zoneId, relay: { $in: REVIEWED_RELAYS }, at: { $gte: from, $lt: to } }).sort({ at: 1 }).lean(),
    RelayEvent.aggregate<{ _id: { node_id: Types.ObjectId; relay: ReviewedRelay }; state: boolean }>([
      { $match: { zone_id: zoneId, relay: { $in: [...REVIEWED_RELAYS] }, at: { $lt: from } } },
      { $sort: { at: -1 } },
      { $group: { _id: { node_id: '$node_id', relay: '$relay' }, state: { $first: '$state' } } },
    ]),
    SensorNode.find({ zone_id: zoneId }).select('device_id').lean(),
  ])
  const deviceId = new Map(nodes.map(n => [String(n._id), n.device_id]))
  const prior = new Map(priors.map(p => [`${p._id.node_id}|${p._id.relay}`, p.state]))
  const groups = new Map<string, typeof events>()
  for (const e of events) {
    const key = `${e.node_id}|${e.relay}`
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const relays: RelayDayReview[] = [...groups.entries()].map(([key, rows]) => {
    const relay = rows[0].relay as ReviewedRelay
    const budget = switchingBudgetPerDay(relay)!
    const byCause = Object.fromEntries(RELAY_EVENT_CAUSES.map(c => [c, 0])) as Record<RelayEventCause, number>
    let on = prior.get(key) ?? false
    let since = from.getTime()
    let onMs = 0
    let shortCycles = 0
    rows.forEach((e, i) => {
      byCause[e.cause]++
      if (on) onMs += e.at.getTime() - since
      on = e.state
      since = e.at.getTime()
      const previous = rows[i - 1]
      if (previous && previous.cause === 'AUTO' && e.cause === 'AUTO' && e.at.getTime() - previous.at.getTime() < SHORT_CYCLE_SEC * 1000) shortCycles++
    })
    if (on) onMs += Math.max(0, end.getTime() - since)
    return {
      node_id: rows[0].node_id, device_id: deviceId.get(String(rows[0].node_id)) ?? null, relay,
      switches: rows.length, by_cause: byCause, auto_switches: byCause.AUTO, budget, over_budget: byCause.AUTO > budget,
      on_sec: Math.round(onMs / 1000), short_cycles: shortCycles,
    }
  }).sort((a, b) => String(a.device_id).localeCompare(String(b.device_id)) || a.relay.localeCompare(b.relay))
  return {
    date, from, to,
    budget_per_day: Object.fromEntries(REVIEWED_RELAYS.map(r => [r, switchingBudgetPerDay(r)])) as Record<ReviewedRelay, number>,
    relays,
    needs_review: relays.some(r => r.over_budget || r.short_cycles > 0),
  }
}

export async function getSwitchingReview(user: CurrentUser, zoneId: string, date?: string) {
  const { zone } = await assertZoneAccess(zoneId, user)
  const now = new Date()
  const day = date ?? vnDateOf(new Date(now.getTime() - DAY_MS))
  if (day > vnDateOf(now)) throw BadRequestError('Chưa tới ngày này')
  const review = await reviewZoneDay(zone._id, day, now)
  // Rà soát của ngày D chạy lúc 00:20 ngày D+1
  const proposal = await CoefficientProposal.findOne({
    zone_id: zone._id, source: 'SWITCHING_REVIEW', created_at: { $gte: review.to, $lt: new Date(review.to.getTime() + DAY_MS) },
  }).sort({ created_at: -1 }).lean()
  if (proposal) return { ...review, proposal, predicted: proposal.predicted ?? null, reason: null }
  if (!review.needs_review) return { ...review, proposal: null, predicted: null, reason: 'Trong hạn mức đóng cắt và không có chu kỳ ngắn' }
  const live = await suggestTuning(zone, review.to < now ? review.to : now, { minimiseSwitching: true })
  return {
    ...review, proposal: null, predicted: 'predicted' in live ? live.predicted : null,
    reason: live.reason ?? 'Rà soát lúc 00:20 hôm sau sẽ mở đề xuất cho chuyên gia',
  }
}

// Hôm qua theo giờ Việt Nam, mỗi Zone có Bộ điều khiển: vượt hạn mức hoặc có chu kỳ ngắn thì mở đề xuất ít đóng cắt hơn
export async function runSwitchingReview(now = new Date()): Promise<{ reviewed: number; proposed: number }> {
  const date = vnDateOf(new Date(now.getTime() - DAY_MS))
  const zoneIds = await SensorNode.distinct('zone_id', IN_SERVICE)
  const zones = await Zone.find({ _id: { $in: zoneIds } })
  let proposed = 0
  for (const zone of zones) {
    try {
      const review = await reviewZoneDay(zone._id, date, now)
      if (!review.needs_review) continue
      const result = await suggestTuning(zone, review.to, { minimiseSwitching: true })
      if (!result.suggestion || !('predicted' in result)) continue
      const house = await House.findById(zone.house_id).select('farm_id').lean()
      const farm = house ? await Farm.findById(house.farm_id).select('members') : null
      if (!farm) continue
      await openSwitchingProposal(zone, farm, result.suggestion, result.predicted)
      proposed++
    } catch (err) {
      logger.error('Rà soát đóng cắt của Zone thất bại', { err, zoneId: String(zone._id) })
    }
  }
  return { reviewed: zones.length, proposed }
}

const FALSE_ALERT_GROUP: Partial<Record<AlertType, 'thresholds' | 'detection' | 'return_rate_drop'>> = {
  NOISE_ANOMALY: 'detection', FORECAST_BREACH: 'thresholds', LOW_RETURN_RATE: 'return_rate_drop',
}
const TYPE_LABEL: Partial<Record<AlertType, string>> = {
  NOISE_ANOMALY: 'tiếng ồn bất thường', FORECAST_BREACH: 'dự báo vượt ngưỡng', LOW_RETURN_RATE: 'tỷ lệ chim về thấp',
}
const METRIC_THRESHOLDS: Record<string, Array<keyof IZone['thresholds']>> = {
  temperature: ['temp_min', 'temp_max'], humidity: ['humidity_min', 'humidity_max'],
}

// Giá trị hiện tại của tham số ứng với loại cảnh báo; đề xuất không kèm giá trị mới
function currentValues(type: AlertType, zone: IZone | null, house: { bird_count_tuning?: { return_rate_drop_pct?: number } } | null, metrics: Set<string>) {
  if (type === 'LOW_RETURN_RATE') return { return_rate_drop_pct: house?.bird_count_tuning?.return_rate_drop_pct }
  if (!zone) return null
  if (type === 'NOISE_ANOMALY') return { noise_margin_db: zone.detection_tuning.noise_margin_db, noise_min_sec: zone.detection_tuning.noise_min_sec }
  const keys = [...metrics].flatMap(m => METRIC_THRESHOLDS[m] ?? [])
  const chosen = keys.length > 0 ? keys : [...METRIC_THRESHOLDS.temperature, ...METRIC_THRESHOLDS.humidity]
  return Object.fromEntries(chosen.map(k => [k, zone.thresholds[k]]))
}

// Đếm từ sau lần quyết định gần nhất của cùng đề xuất, để đề xuất vừa bị bác không mở lại từ đúng các cảnh báo ấy
export async function runFalseAlertReview(now = new Date()): Promise<number> {
  const since = new Date(now.getTime() - FALSE_ALERT_WINDOW_DAYS * DAY_MS)
  const alerts = await Alert.find({ type: { $in: Object.keys(FALSE_ALERT_GROUP) }, created_at: { $gte: since, $lte: now } })
    .select('farm_id zone_id house_id type title created_at expert_verdict onsite_checks metadata details').sort({ created_at: 1 }).lean()
  const falseVisits = new Set((await WorkOrder.find({ alert_id: { $in: alerts.map(a => a._id) }, outcome: 'FALSE_ALERT' }).distinct('alert_id')).map(String))
  const groups = new Map<string, typeof alerts>()
  for (const a of alerts) {
    const target = a.type === 'LOW_RETURN_RATE' ? a.house_id : a.zone_id
    if (!target) continue
    const key = `${a.type}|${target}`
    groups.set(key, [...(groups.get(key) ?? []), a])
  }
  let opened = 0
  for (const [key, all] of groups) {
    const [type, targetId] = key.split('|') as [AlertType, string]
    const group = FALSE_ALERT_GROUP[type]!
    try {
      const lastDecision = await ParameterReview.findOne({
        target_id: targetId, group, source: 'FALSE_ALERT_REVIEW', status: { $in: ['ACCEPTED', 'REJECTED'] },
      }).sort({ reviewed_at: -1 }).select('reviewed_at').lean()
      const counted = all.filter(a => !lastDecision?.reviewed_at || a.created_at > lastDecision.reviewed_at)
      const evidence: FalseAlertEvidence[] = counted.map(a => ({
        alert_id: a._id, at: a.created_at, title: a.title,
        false_by: a.expert_verdict?.result === 'REJECTED' ? 'REJECTED'
          : a.onsite_checks?.some(c => c.observation === 'NOTHING_UNUSUAL') ? 'NOTHING_UNUSUAL'
            : falseVisits.has(String(a._id)) ? 'FALSE_ALERT' : undefined,
        reading: (a.metadata as Record<string, unknown> | undefined)?.predicted as Record<string, unknown> ?? a.details ?? undefined,
      }))
      const falseCount = evidence.filter(e => e.false_by).length
      if (counted.length < FALSE_ALERT_MIN_COUNT || falseCount / counted.length < FALSE_ALERT_MIN_SHARE) continue

      const zone = type === 'LOW_RETURN_RATE' ? null : await Zone.findById(targetId)
      const house = await House.findById(zone ? zone.house_id : targetId).select('name farm_id bird_count_tuning').lean()
      const farm = house ? await Farm.findById(house.farm_id).select('members') : null
      if (!house || !farm) continue
      const metrics = new Set(counted.map(a => (a.metadata as { predicted?: { metric?: string } } | undefined)?.predicted?.metric).filter((m): m is string => !!m))
      const current = currentValues(type, zone, house, metrics)
      if (!current) continue
      const open = await ParameterReview.findOne({ target_id: targetId, group, source: 'FALSE_ALERT_REVIEW', status: 'PROPOSED' }).select('_id').lean()
      if (open) {
        // Đã báo người quyết định: chỉ cập nhật bằng chứng
        await ParameterReview.updateOne({ _id: open._id, status: 'PROPOSED' }, { $set: { evidence, old_values: current } })
        continue
      }
      const place = zone ? `Zone "${zone.name}"` : `Nhà "${house.name}"`
      await proposeParameterChange({
        farm, group, zone: zone ?? undefined, house: { _id: house._id, name: house.name },
        current, proposed: {}, source: 'FALSE_ALERT_REVIEW', evidence,
        notice: {
          title: `Cần xem lại ${GROUP_LABEL[group]}: ${place} có nhiều cảnh báo giả`,
          body: `${falseCount}/${counted.length} cảnh báo ${TYPE_LABEL[type]} trong ${FALSE_ALERT_WINDOW_DAYS} ngày bị bác, kiểm tra tại chỗ thấy bình thường hoặc là báo động giả. Đặt giá trị mới hoặc bác đề xuất.`,
        },
      })
      opened++
    } catch (err) {
      logger.error('Đếm cảnh báo giả thất bại', { err, key })
    }
  }
  return opened
}
