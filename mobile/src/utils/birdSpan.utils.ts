import type { AnalyticsRange } from '@/types'
import type { BirdPeriod } from '@/utils/analytics.utils'

// Một lựa chọn thời gian của tab Đàn chim ở màn Phân tích chuyên gia (user, 03/12/2026: bỏ hàng Ngày / Tuần / Tháng trong biểu đồ vì
// trùng hàng khoảng ở trên): 7, 30 ngày gộp theo ngày; 12 tuần gộp theo tuần (tỷ lệ về tổ theo tuần); 12 tháng gộp theo tháng (xu hướng
// đàn theo tháng) — ANALYTICS-FR-002. 12 tuần, 12 tháng là lựa chọn giao diện, không có nguồn trong Report 3
export type BirdSpan = '7d' | '30d' | '12w' | '12m'
export const BIRD_SPANS: readonly BirdSpan[] = ['7d', '30d', '12w', '12m']
const BIRD_SPAN_DAYS: Record<BirdSpan, number> = { '7d': 7, '30d': 30, '12w': 12 * 7, '12m': 365 }

// Lựa chọn đang xem từ khoảng và cách gộp đã nhớ: gộp tuần, tháng là 12 tuần, 12 tháng; gộp ngày theo khoảng (24 giờ, 1 giờ, 6 giờ của
// các tab khác thì 7 ngày)
export function getBirdSpan(range: AnalyticsRange, period: BirdPeriod): BirdSpan {
  if (period === 'week') return '12w'
  if (period === 'month') return '12m'
  return range === '30d' ? '30d' : '7d'
}

// Số ngày tải cho biểu đồ ra / về của một lựa chọn
export function getBirdSpanDays(span: BirdSpan): number {
  return BIRD_SPAN_DAYS[span]
}

// Cách gộp và khoảng (chỉ 7, 30 ngày đổi khoảng chung của màn) của một lựa chọn
export function getBirdSpanSelection(span: BirdSpan): { period: BirdPeriod; range: AnalyticsRange | null } {
  if (span === '12w') return { period: 'week', range: null }
  if (span === '12m') return { period: 'month', range: null }
  return { period: 'day', range: span }
}
