import type { ComparisonSortKey, SortOrder } from '@/types'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

// Kỳ so sánh như web: 7, 30, 90 ngày, mặc định 30 như backend
export const COMPARISON_PERIODS = [7, 30, 90] as const
export type ComparisonPeriod = (typeof COMPARISON_PERIODS)[number]
export const DEFAULT_COMPARISON_PERIOD: ComparisonPeriod = 30

export type ComparisonMetric = Exclude<ComparisonSortKey, 'name'>

// Chỉ số của một nhà theo thứ tự nhóm của bảng web (môi trường, đàn chim, cảnh báo, điện năng và sản lượng); cùng chữ cột web
export const COMPARISON_METRICS: { key: ComparisonMetric; label: string }[] = [
  { key: 'time_in_range_pct', label: 'Thời gian trong ngưỡng' },
  { key: 'good_days_pct', label: 'Ngày trạng thái Tốt' },
  { key: 'return_rate_avg', label: 'Tỷ lệ về trung bình' },
  { key: 'flock_trend_pct', label: 'Xu hướng đàn' },
  { key: 'alerts_raised', label: 'Cảnh báo trong kỳ' },
  { key: 'alerts_open', label: 'Cảnh báo chưa xử lý' },
  { key: 'mttr_min', label: 'Thời gian xử lý trung bình' },
  { key: 'energy_kwh', label: 'Điện năng (ước tính)' },
  { key: 'last_cycle_yield_g', label: 'Sản lượng chu kỳ gần nhất' },
]

// Chip "Sắp theo": tên ngắn để cả hàng chip đọc được trên điện thoại
export const COMPARISON_SORT_OPTIONS: { key: ComparisonSortKey; label: string }[] = [
  { key: 'name', label: 'Tên nhà' },
  { key: 'time_in_range_pct', label: 'Trong ngưỡng' },
  { key: 'good_days_pct', label: 'Ngày Tốt' },
  { key: 'return_rate_avg', label: 'Tỷ lệ về' },
  { key: 'flock_trend_pct', label: 'Xu hướng đàn' },
  { key: 'alerts_raised', label: 'Cảnh báo' },
  { key: 'alerts_open', label: 'Chưa xử lý' },
  { key: 'mttr_min', label: 'Thời gian xử lý' },
  { key: 'energy_kwh', label: 'Điện năng' },
  { key: 'last_cycle_yield_g', label: 'Sản lượng' },
]

// Chiều sắp khi chọn một tiêu chí: giữ chiều đang dùng nếu chọn lại tiêu chí đó; tiêu chí mới thì tên A → Z, số liệu cao → thấp
// (như web)
export function getComparisonSortSelection(
  current: { sort: ComparisonSortKey; order: SortOrder },
  key: ComparisonSortKey,
): { sort: ComparisonSortKey; order: SortOrder } {
  if (key === current.sort) return current
  return { sort: key, order: key === 'name' ? 'asc' : 'desc' }
}

// Chiều sắp ghi bằng chữ thay cho mũi tên (user, 09/12/2026: "Tên nhà ↑" khó hiểu): tên theo A → Z, số liệu theo cao → thấp
export function getComparisonOrderLabel(sort: ComparisonSortKey, order: SortOrder): string {
  if (sort === 'name') return order === 'asc' ? 'A → Z' : 'Z → A'
  return order === 'desc' ? t('Cao → thấp') : t('Thấp → cao')
}

// Một giá trị so sánh như bảng web; chưa có số thì "_"
export function formatComparisonValue(metric: ComparisonMetric, value: number | null): string {
  if (value === null) return '_'
  switch (metric) {
    case 'time_in_range_pct':
    case 'good_days_pct':
    case 'return_rate_avg':
      return formatPercentValue(value, 1)
    case 'flock_trend_pct':
      return `${value > 0 ? '+' : value < 0 ? '-' : ''}${formatPercentValue(Math.abs(value), 1)}`
    case 'alerts_raised':
    case 'alerts_open':
      return formatDecimal(value, 0)
    case 'mttr_min':
      return t('{count} phút', { count: formatDecimal(value, 0) })
    case 'energy_kwh':
      return t('{value} kWh', { value: formatDecimal(value, 1) })
    case 'last_cycle_yield_g':
      return t('{value} kg', { value: formatDecimal(value / 1000, 2) })
  }
}

// Số đáng chú ý tô cam như web: đàn đang giảm, còn cảnh báo chưa đóng
export function isComparisonWarning(metric: ComparisonMetric, value: number | null): boolean {
  if (value === null) return false
  if (metric === 'flock_trend_pct') return value < 0
  if (metric === 'alerts_open') return value > 0
  return false
}

// Mốc cuối backend trả là mốc không gồm: ngày cuối của kỳ là ngày trước mốc đó
export function getComparisonLastDay(to: string): string {
  return new Date(Date.parse(to) - 1).toISOString()
}
