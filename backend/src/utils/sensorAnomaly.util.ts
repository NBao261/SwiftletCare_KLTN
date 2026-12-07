// Bổ sung SENSOR_FAULT (firmware chỉ bắt timeout). Dùng giá trị thô: lọc sẽ che mất lỗi cần bắt
export type AnomalyMetric = 'temperature' | 'humidity' | 'nh3_ppm' | 'co2_ppm'

export interface AnomalySample {
  timestamp: Date
  temperature?: number | null
  humidity?: number | null
  nh3_ppm?: number | null
  co2_ppm?: number | null
}

export interface AnomalyFinding {
  kind: 'STUCK' | 'SPIKE'
  metric: AnomalyMetric
  detail: string
}

const METRIC_LABEL: Record<AnomalyMetric, string> = {
  temperature: 'Nhiệt độ', humidity: 'Độ ẩm', nh3_ppm: 'NH3', co2_ppm: 'CO2',
}

// Chỉ nhiệt/ẩm: NH3/CO2 số nguyên và lux ~0 đứng yên là bình thường
export const STUCK_MIN_MS = 2 * 3600_000
export const STUCK_MIN_SAMPLES = 360 // >= 1/2 số mẫu của 2 giờ: mất mạng một lúc vẫn xét được
const STUCK_METRICS: AnomalyMetric[] = ['temperature', 'humidity']

// Nhà yến kín không đổi nhanh vậy
export const SPIKE_LIMITS: Record<AnomalyMetric, number> = { temperature: 2, humidity: 10, nh3_ppm: 20, co2_ppm: 500 }
export const SPIKE_MAX_GAP_MS = 30_000
export const SPIKE_MIN_JUMPS = 3 // 1 spike = 2 lần nhảy; 3 lần là lặp lại

const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)

export function findStuck(samples: AnomalySample[]): AnomalyFinding[] {
  const findings: AnomalyFinding[] = []
  for (const metric of STUCK_METRICS) {
    const points = samples.filter(s => finite(s[metric]))
    if (points.length < STUCK_MIN_SAMPLES) continue
    const span = points[points.length - 1].timestamp.getTime() - points[0].timestamp.getTime()
    if (span < STUCK_MIN_MS * 0.9) continue
    const first = points[0][metric]
    if (!points.every(p => p[metric] === first)) continue

    const othersMove = (['temperature', 'humidity', 'co2_ppm'] as AnomalyMetric[])
      .filter(m => m !== metric)
      .some(m => new Set(samples.map(s => s[m]).filter(finite)).size > 1)
    findings.push({
      kind: 'STUCK',
      metric,
      detail: `${METRIC_LABEL[metric]} đứng yên ở ${first} suốt ${Math.round(span / 60_000)} phút` +
        (othersMove ? ' trong khi các chỉ số khác vẫn thay đổi, nghi cảm biến bị kẹt' : ', mọi chỉ số đều đứng yên, nghi bộ điều khiển bị treo'),
    })
  }
  return findings
}

export function findSpikes(samples: AnomalySample[]): AnomalyFinding[] {
  const findings: AnomalyFinding[] = []
  for (const metric of Object.keys(SPIKE_LIMITS) as AnomalyMetric[]) {
    let jumps = 0
    let maxJump = 0
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1][metric]
      const b = samples[i][metric]
      if (!finite(a) || !finite(b)) continue
      if (samples[i].timestamp.getTime() - samples[i - 1].timestamp.getTime() > SPIKE_MAX_GAP_MS) continue
      const jump = Math.abs(b - a)
      if (jump > SPIKE_LIMITS[metric]) {
        jumps++
        maxJump = Math.max(maxJump, jump)
      }
    }
    if (jumps >= SPIKE_MIN_JUMPS) {
      findings.push({
        kind: 'SPIKE',
        metric,
        detail: `${METRIC_LABEL[metric]} nhảy bất thường ${jumps} lần (lớn nhất ${Math.round(maxJump * 10) / 10}) giữa 2 lần đo liền nhau. Nghi nhiễu đường truyền cảm biến hoặc cảm biến hỏng.`,
      })
    }
  }
  return findings
}
