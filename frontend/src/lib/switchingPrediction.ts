// Dự đoán đóng cắt của đề xuất hệ số (BR-48): dùng ở thẻ đề xuất, hộp gợi ý và thẻ rà soát của trang Zone
import type { SwitchingPredicted } from '@/types/expert/reviews.types'

export type SwitchingMetric = 'switchesMisting' | 'switchesVentilation' | 'shortCycles'

export interface SwitchingPredictionRow {
  metric: SwitchingMetric
  now: number
  suggested: number
}

const METRICS: SwitchingMetric[] = ['switchesMisting', 'switchesVentilation', 'shortCycles']
// Tên chỉ số trong dữ liệu backend
const FIELD = { switchesMisting: 'switches_misting', switchesVentilation: 'switches_ventilation', shortCycles: 'short_cycles' } as const

// Chỉ các chỉ số có đủ hai số hiện tại và gợi ý
export function switchingPredictions(predicted: SwitchingPredicted | null | undefined): SwitchingPredictionRow[] {
  if (!predicted) return []
  return METRICS.flatMap(metric => {
    const now = predicted[`${FIELD[metric]}_now`]
    const suggested = predicted[`${FIELD[metric]}_suggested`]
    return typeof now === 'number' && typeof suggested === 'number' ? [{ metric, now, suggested }] : []
  })
}
