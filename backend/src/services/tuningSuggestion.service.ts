import { Types } from 'mongoose'
import { Telemetry } from '@/models/telemetry.model'
import { assertZoneAccess } from '@/utils/farmAccess.util'
import {
  fitPlantModel, searchFewerSwitches, searchTuning, simulate, type SimResult, type Step, type Tuning,
} from '@/utils/fuzzyModel.util'
import type { IZone } from '@/models/houseZone.model'
import type { CurrentUser, FuzzyTuning } from '@/types'

const STEP_MS = 10 * 60_000
const LOOKBACK_MS = 14 * 86400_000
const MIN_DAYS = 3
const MIN_R2 = 0.3
const SIM_STEPS = 144 // 24 giờ
// Dưới mức này coi như đã ổn, không đề xuất cho có
const MIN_IMPROVEMENT = 1
// Ít đóng cắt hơn nhưng không được thấy rõ khí hậu kém đi
export const SWITCHING_TRADEOFF_PTS = 2

const round1 = (v: number) => Math.round(v * 10) / 10

const toTuning = (t: FuzzyTuning): Tuning => ({
  humidityBand: t.fuzzy_humidity_band, tempBand: t.fuzzy_temp_band, fanDryLevel: t.fuzzy_fan_dry_level / 100, windowSec: t.fuzzy_window_sec,
})

const wear = (r: SimResult) => ({
  switchesMisting: Math.round(r.switches.misting), switchesVentilation: Math.round(r.switches.ventilation),
  shortCycles: Math.round(r.shortCycles.misting + r.shortCycles.ventilation),
})

export async function getTuningSuggestion(user: CurrentUser, zoneId: string, now = new Date()) {
  const { zone } = await assertZoneAccess(zoneId, user)
  return suggestTuning(zone, now)
}

// Chỉ đề xuất, không ghi. Từ chối khi dữ liệu ít, R² thấp hoặc phi vật lý.
// minimiseSwitching: rà soát đóng cắt mỗi ngày, chọn bộ ít đóng cắt nhất trong mức đánh đổi
export async function suggestTuning(
  zone: Pick<IZone, '_id' | 'thresholds' | 'fuzzy_tuning'>, now = new Date(), opts: { minimiseSwitching?: boolean } = {},
) {
  const t = zone.thresholds
  const current = zone.fuzzy_tuning

  const rows = await Telemetry.aggregate<{
    _id: Date; humidity: number | null; temperature: number | null; misting: number | null; ventilation: number | null
  }>([
    { $match: { zone_id: new Types.ObjectId(String(zone._id)), timestamp: { $gte: new Date(now.getTime() - LOOKBACK_MS), $lte: now }, misting_pct: { $exists: true } } },
    {
      $group: {
        _id: { $toDate: { $subtract: [{ $toLong: '$timestamp' }, { $mod: [{ $toLong: '$timestamp' }, STEP_MS] }] } },
        humidity: { $avg: '$humidity' }, temperature: { $avg: '$temperature' },
        misting: { $avg: '$misting_pct' }, ventilation: { $avg: '$ventilation_pct' },
      },
    },
    { $sort: { _id: 1 } },
  ])

  // Mất kết nối thì cắt đoạn
  const runs: Step[][] = []
  let run: Step[] = []
  let prevAt = 0
  for (const r of rows) {
    const ok = [r.humidity, r.temperature, r.misting, r.ventilation].every(v => typeof v === 'number')
    if (!ok || (run.length > 0 && r._id.getTime() - prevAt !== STEP_MS)) {
      if (run.length > 1) runs.push(run)
      run = []
    }
    if (ok) run.push({ humidity: r.humidity!, temperature: r.temperature!, misting: r.misting!, ventilation: r.ventilation! })
    prevAt = r._id.getTime()
  }
  if (run.length > 1) runs.push(run)

  const days = rows.length > 1 ? (rows[rows.length - 1]._id.getTime() - rows[0]._id.getTime()) / 86400_000 : 0
  const model = fitPlantModel(runs)
  const base = { current, model: model ? { r2: round1(model.r2 * 100) / 100, samples: model.samples, days: round1(days) } : null }

  if (days < MIN_DAYS || !model) {
    return { ...base, suggestion: null, reason: `Cần ít nhất ${MIN_DAYS} ngày dữ liệu từ firmware ≥ 1.1.0 (hiện có ${round1(days)} ngày)` }
  }
  if (model.r2 < MIN_R2) {
    return { ...base, suggestion: null, reason: `Dữ liệu chưa đủ khớp để gợi ý (R² = ${round1(model.r2 * 100) / 100} < ${MIN_R2}), gợi ý chưa đáng tin` }
  }
  if (model.a <= 0) {
    return { ...base, suggestion: null, reason: 'Phun sương không làm tăng độ ẩm. Kiểm tra bơm và béc phun trước khi chỉnh hệ số' }
  }

  const day = runs.flat().slice(-SIM_STEPS)
  const limits = { hMin: t.humidity_min, hMax: t.humidity_max, tMax: t.temp_max }
  const currentTuning = toTuning(current)
  const currentSim = simulate(model, day, limits, currentTuning)
  const predictedOf = (sim: SimResult) => {
    const [now_, suggested] = [wear(currentSim), wear(sim)]
    return {
      in_range_now: round1(currentSim.inRangePct), in_range_suggested: round1(sim.inRangePct),
      misting_now: Math.round(currentSim.mistingAvgPct), misting_suggested: Math.round(sim.mistingAvgPct),
      switches_misting_now: now_.switchesMisting, switches_misting_suggested: suggested.switchesMisting,
      switches_ventilation_now: now_.switchesVentilation, switches_ventilation_suggested: suggested.switchesVentilation,
      short_cycles_now: now_.shortCycles, short_cycles_suggested: suggested.shortCycles,
    }
  }
  const suggestionOf = (tuning: Tuning, withWindow: boolean): Partial<FuzzyTuning> => ({
    fuzzy_humidity_band: tuning.humidityBand,
    fuzzy_temp_band: tuning.tempBand,
    fuzzy_fan_dry_level: Math.round(tuning.fanDryLevel * 100),
    ...(withWindow && { fuzzy_window_sec: tuning.windowSec }),
  })

  if (opts.minimiseSwitching) {
    const { best, refused } = searchFewerSwitches(model, day, limits, currentSim, SWITCHING_TRADEOFF_PTS)
    if (!best) {
      const reason = refused
        ? `Bộ hệ số ít bật tắt nhất làm thời gian trong ngưỡng giảm ${round1(currentSim.inRangePct - refused.result.inRangePct)} điểm, quá mức đánh đổi ${SWITCHING_TRADEOFF_PTS} điểm`
        : 'Không có bộ hệ số nào ít bật tắt hơn bộ hiện tại'
      return { ...base, predicted: refused ? predictedOf(refused.result) : predictedOf(currentSim), suggestion: null, reason }
    }
    return { ...base, predicted: predictedOf(best.result), suggestion: suggestionOf(best.tuning, true), reason: null }
  }

  // Cửa sổ không đổi điểm của mô hình 10 phút: giữ cửa sổ hiện tại
  const found = searchTuning(model, day, limits)
  const bestTuning = { ...found.tuning, windowSec: currentTuning.windowSec }
  const bestSim = simulate(model, day, limits, bestTuning)
  const predicted = predictedOf(bestSim)
  if (currentSim.score - bestSim.score < MIN_IMPROVEMENT) {
    return { ...base, predicted, suggestion: null, reason: 'Hệ số hiện tại đã gần tốt nhất, chưa cần đổi' }
  }
  return { ...base, predicted, suggestion: suggestionOf(bestTuning, false), reason: null }
}
