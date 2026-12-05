// Bản TS của firmware/src/pid/FuzzyControl.cpp, phải khớp (test dùng ca của firmware/test/test_fuzzy). Hồi quy Δh rồi mô phỏng 24 giờ trên lưới
// windowSec chỉ dùng khi mô phỏng đóng cắt; firmware đọc riêng Config::fuzzyWindowSec
export interface Tuning { humidityBand: number; tempBand: number; fanDryLevel: number /* 0..1 */; windowSec?: number }
export const DEFAULT_TUNING: Tuning = { humidityBand: 8, tempBand: 4, fanDryLevel: 0.4, windowSec: 120 }

export const rampDown = (x: number, a: number, b: number) => (x <= a ? 1 : x >= b ? 0 : (b - x) / (b - a))
export const rampUp = (x: number, a: number, b: number) => 1 - rampDown(x, a, b)
export const tri = (x: number, a: number, b: number, c: number) =>
  x <= a || x >= c ? 0 : x <= b ? (x - a) / (b - a) : (c - x) / (c - b)

// Phải bằng FuzzyControl::HUMIDITY_SATURATION_MAX
export const HUMIDITY_SATURATION_MAX = 101
// Khớp FuzzyControl::inputsValid
export const inputsValid = (t: number, h: number) =>
  Number.isFinite(t) && Number.isFinite(h) && t >= -40 && t <= 80 && h >= 0 && h <= HUMIDITY_SATURATION_MAX

const humidityLow = (h: number, hMin: number, s: number) => rampDown(h, hMin - 5 * s, hMin + 3 * s)
const isHot = (t: number, tMax: number, k: number) => rampUp(t, tMax - 3 * k, tMax + k)
function defuzzify(w: number[], z: number[]) {
  let num = 0
  let den = 0
  w.forEach((wi, i) => { num += wi * z[i]; den += wi })
  return den > 0 ? num / den : 0
}

export function mistingDemand(h: number, t: number, hMin: number, hMax: number, tMax: number, tuning: Tuning = DEFAULT_TUNING) {
  if (!inputsValid(t, h)) return 0
  const s = tuning.humidityBand / 8
  const low = humidityLow(h, hMin, s)
  const mid = tri(h, hMin - 3 * s, hMin + 5 * s, hMin + 13 * s)
  const high = rampUp(h, hMax - 10, hMax)
  const hot = isHot(t, tMax, tuning.tempBand / 4)
  return defuzzify([low, Math.min(mid, hot), Math.min(mid, 1 - hot), high], [1, 0.5, 0, 0])
}

// NH3/CO2 không là đầu vào
export function ventilationDemand(t: number, h: number, tMax: number, hMin: number, tuning: Tuning = DEFAULT_TUNING) {
  if (!inputsValid(t, h)) return 0
  const hot = isHot(t, tMax, tuning.tempBand / 4)
  const dry = humidityLow(h, hMin, tuning.humidityBand / 8)
  return defuzzify([Math.min(hot, 1 - dry), Math.min(hot, dry), 1 - hot], [1, tuning.fanDryLevel, 0])
}

export interface Step { humidity: number; temperature: number; misting: number; ventilation: number }
export interface PlantModel { a: number; b: number; c: number; d: number; tMean: number; r2: number; samples: number }

// null nếu suy biến (dữ liệu không đủ đa dạng)
function solve(A: number[][], y: number[]): number[] | null {
  const n = y.length
  const M = A.map((row, i) => [...row, y[i]])
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    if (Math.abs(M[pivot][col]) < 1e-9) return null
    ;[M[col], M[pivot]] = [M[pivot], M[col]]
    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const f = M[r][col] / M[col][col]
      for (let k = col; k <= n; k++) M[r][k] -= f * M[col][k]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}

// XᵀX·β = Xᵀy
export function fitPlantModel(steps: Step[][]): PlantModel | null {
  const rows: number[][] = []
  const ys: number[] = []
  const temps = steps.flat().map(s => s.temperature)
  const tMean = temps.reduce((a, b) => a + b, 0) / (temps.length || 1)
  for (const run of steps) {
    for (let i = 0; i + 1 < run.length; i++) {
      rows.push([run[i].misting, run[i].ventilation, run[i].temperature - tMean, 1])
      ys.push(run[i + 1].humidity - run[i].humidity)
    }
  }
  if (rows.length < 8) return null
  const XtX = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => rows.reduce((s, r) => s + r[i] * r[j], 0)))
  const Xty = [0, 1, 2, 3].map(i => rows.reduce((s, r, k) => s + r[i] * ys[k], 0))
  const beta = solve(XtX, Xty)
  if (!beta) return null
  const [a, b, c, d] = beta
  const yMean = ys.reduce((s, v) => s + v, 0) / ys.length
  const ssTot = ys.reduce((s, v) => s + (v - yMean) ** 2, 0)
  const ssRes = rows.reduce((s, r, k) => s + (ys[k] - (a * r[0] + b * r[1] + c * r[2] + d)) ** 2, 0)
  return { a, b, c, d, tMean, r2: ssTot > 0 ? 1 - ssRes / ssTot : 0, samples: rows.length }
}

export interface Limits { hMin: number; hMax: number; tMax: number }
export interface RelayCounts { misting: number; ventilation: number }
export interface SimResult { inRangePct: number; mistingAvgPct: number; score: number; switches: RelayCounts; shortCycles: RelayCounts }

const STEP_SEC = 600
// Một chu kỳ điều khiển của firmware: xung ngắn hơn chỉ làm mòn relay
export const SHORT_CYCLE_SEC = 10

// Chia thời gian theo cửa sổ (FuzzyControl::timeProportionalOn): mỗi cửa sổ bật một lần, tắt một lần khi 0 < nhu cầu < 1.
// Bước 10 phút không thấy ẩm dao động trong cửa sổ, nên cửa sổ chỉ đổi số lần đóng cắt, không đổi thời gian trong ngưỡng
export function relaySwitching(demand: number, windowSec: number): { switches: number; shortCycles: number } {
  if (demand <= 0 || demand >= 1) return { switches: 0, shortCycles: 0 }
  const windows = STEP_SEC / windowSec
  const shortest = Math.min(demand, 1 - demand) * windowSec
  return { switches: 2 * windows, shortCycles: shortest < SHORT_CYCLE_SEC ? windows : 0 }
}

// Càng thấp càng tốt: % ngoài ngưỡng + phạt nhẹ lượng nước
export const WATER_PENALTY = 0.1

export function simulate(model: PlantModel, day: Step[], limits: Limits, tuning: Tuning): SimResult {
  let h = day[0].humidity
  let inRange = 0
  let mistSum = 0
  const windowSec = tuning.windowSec ?? DEFAULT_TUNING.windowSec!
  const switches = { misting: 0, ventilation: 0 }
  const shortCycles = { misting: 0, ventilation: 0 }
  for (const s of day) {
    if (h >= limits.hMin && h <= limits.hMax) inRange++
    const mist = 100 * mistingDemand(h, s.temperature, limits.hMin, limits.hMax, limits.tMax, tuning)
    const vent = 100 * ventilationDemand(s.temperature, h, limits.tMax, limits.hMin, tuning)
    mistSum += mist
    for (const [relay, demand] of [['misting', mist], ['ventilation', vent]] as const) {
      const counted = relaySwitching(demand / 100, windowSec)
      switches[relay] += counted.switches
      shortCycles[relay] += counted.shortCycles
    }
    h = Math.min(100, Math.max(0, h + model.a * mist + model.b * vent + model.c * (s.temperature - model.tMean) + model.d))
  }
  const inRangePct = (100 * inRange) / day.length
  const mistingAvgPct = mistSum / day.length
  return { inRangePct, mistingAvgPct, score: (100 - inRangePct) + WATER_PENALTY * mistingAvgPct, switches, shortCycles }
}

// 5 × 3 × 2 × 4 = 120 bộ, chứa bộ mặc định
export const GRID = {
  humidityBand: [4, 6, 8, 12, 16],
  tempBand: [2, 4, 6],
  fanDryLevel: [0.2, 0.4],
  windowSec: [60, 120, 300, 600],
}

export const totalSwitches = (r: SimResult) => r.switches.misting + r.switches.ventilation
const totalShortCycles = (r: SimResult) => r.shortCycles.misting + r.shortCycles.ventilation

export interface Candidate { tuning: Tuning; result: SimResult }

export function simulateGrid(model: PlantModel, day: Step[], limits: Limits): Candidate[] {
  const candidates: Candidate[] = []
  for (const humidityBand of GRID.humidityBand) {
    for (const tempBand of GRID.tempBand) {
      for (const fanDryLevel of GRID.fanDryLevel) {
        for (const windowSec of GRID.windowSec) {
          const tuning = { humidityBand, tempBand, fanDryLevel, windowSec }
          candidates.push({ tuning, result: simulate(model, day, limits, tuning) })
        }
      }
    }
  }
  return candidates
}

// Cửa sổ không đổi điểm (bước 10 phút): người gọi giữ cửa sổ hiện tại
export function searchTuning(model: PlantModel, day: Step[], limits: Limits): Candidate {
  return simulateGrid(model, day, limits).reduce((best, c) => (c.result.score < best.result.score ? c : best))
}

// Rà soát đóng cắt (BR-06): ít lần đóng cắt nhất mà thời gian trong ngưỡng không thấp hơn bộ hiện tại quá tradeoffPts.
// null kèm bộ ít đóng cắt nhất bị loại khi không bộ nào vừa ít đóng cắt hơn vừa giữ được khí hậu
export function searchFewerSwitches(model: PlantModel, day: Step[], limits: Limits, current: SimResult, tradeoffPts: number) {
  const fewer = simulateGrid(model, day, limits).filter(c =>
    totalSwitches(c.result) < totalSwitches(current) || totalShortCycles(c.result) < totalShortCycles(current))
  const byWear = (a: Candidate, b: Candidate) =>
    totalSwitches(a.result) - totalSwitches(b.result) || totalShortCycles(a.result) - totalShortCycles(b.result) || a.result.score - b.result.score
  const kept = fewer.filter(c => c.result.inRangePct >= current.inRangePct - tradeoffPts).sort(byWear)
  return { best: kept[0] ?? null, refused: kept.length === 0 ? fewer.sort(byWear)[0] ?? null : null }
}
