import type { BirdCountDay } from './birdCount.types'
import type { CoefficientProposal } from './account.types'
import type { FuzzyTuning, Thresholds } from './farm.types'

// Khoảng thời gian của các API phân tích môi trường, điều khiển (ANALYTICS-FR-001)
export type AnalyticsRange = '1h' | '6h' | '24h' | '7d' | '30d'

// GET /analytics/bird-count/daily — ngày không có dữ liệu thì không có dòng
export interface BirdCountDailyResult {
  house_id: string
  from: string
  to: string
  records: BirdCountDay[]
  note?: string
}

// Quy mô đàn của một kỳ (ANALYTICS-FR-002): period là ngày đầu tuần "YYYY-MM-DD" hoặc tháng "YYYY-MM"; days là số ngày đủ phiên
export interface FlockPeriod {
  period: string
  days: number
  mean_morning_exit: number
  change_pct: number | null
}

// GET /analytics/bird-count/trends — chỉ phần quy mô đàn mà app dùng
export interface BirdCountTrendsResult {
  flock_trend?: { weekly: FlockPeriod[]; monthly: FlockPeriod[] }
}

// Một khung 5 phút của cả nhà (VISION-FR-017) — khung không có chim thì backend không trả
export interface BirdCountBucket {
  bucket_start: string
  entry_count: number
  exit_count: number
}

// GET /analytics/bird-count/buckets — tối đa 7 ngày mỗi lần
export interface BirdCountBucketsResult {
  house_id: string
  from: string
  to: string
  buckets: BirdCountBucket[]
}

// Một ngày ghép môi trường của zone với tỉ lệ về tổ của nhà (ANALYTICS-FR-003)
export interface CorrelationPoint {
  date: string
  avg_temperature: number | null
  max_temperature: number | null
  avg_humidity: number | null
  return_rate: number | null
}

// GET /analytics/correlation — chỉ các điểm, hệ số do app tính
export interface CorrelationResult {
  days: number
  points: CorrelationPoint[]
  note?: string
}

// Một điểm trung bình của GET /analytics/env/summary (tối đa khoảng 120 điểm; khung không có mẫu thì không có điểm)
export interface EnvSeriesPoint {
  timestamp: string
  temperature: number | null
  humidity: number | null
  light_lux: number | null
  nh3_ppm: number | null
  co2_ppm: number | null
  sound_db: number | null
  anomalyCount: number
  sampleCount: number
}

// Thời tiết ngoài trời của farm theo giờ (Open-Meteo, ANALYTICS-FR-013), gom cùng bucket với series: điểm phủ
// max(bucketMs, 1 giờ) kể từ timestamp; số thiếu là null, mưa không có số thì null (không ghi 0)
export interface OutdoorWeatherPoint {
  timestamp: string
  temperature: number | null
  humidity: number | null
  precipitation_mm: number | null
}

export interface EnvSummaryResult {
  range: AnalyticsRange
  from: string
  to: string
  bucketMs: number
  series: EnvSeriesPoint[]
  // Số khí cao nhất của cả khoảng: đường trung bình theo khung làm mất đợt vượt ngắn; chưa có số đo thì null
  stats?: { nh3_max?: number | null; co2_max?: number | null } | null
  // Rỗng khi farm không có toạ độ hoặc chưa lấy được thời tiết
  outdoor: OutdoorWeatherPoint[]
}

// Một điểm của GET /analytics/control/performance: độ ẩm, nhiệt và công suất phun sương, quạt (%)
export interface ControlSeriesPoint {
  timestamp: string
  humidity: number | null
  temperature: number | null
  misting_pct: number | null
  ventilation_pct: number | null
}

// Số tổng của cả khoảng (ANALYTICS-FR-008); số lần đóng ngắt/giờ null khi chưa đủ 15 phút dữ liệu
export interface ControlStats {
  sampleCount: number
  humidityInRangePct: number | null
  temperatureInRangePct: number | null
  mistingAvgPct: number | null
  ventilationAvgPct: number | null
  mistingSwitchesPerHour: number | null
  ventilationSwitchesPerHour: number | null
}

// Một lần đổi hệ số trong khoảng: chỉ các khoá đã đổi, không có người đổi
export interface TuningChange {
  changed_at: string
  new_values: Partial<FuzzyTuning>
}

export interface ControlPerformanceResult {
  range: AnalyticsRange
  from: string
  to: string
  bucketMs: number
  thresholds: { humidity_min: number; humidity_max: number; temp_min: number; temp_max: number }
  fuzzy_tuning: FuzzyTuning
  tuning_changes: TuningChange[]
  series: ControlSeriesPoint[]
  stats: ControlStats | null
  // Mốc bảo trì và giờ chạy, số lần bật tắt từng bộ điều khiển kể từ lần bảo trì trước
  service_limits: Record<RelayLoad, LoadUsage>
  relay_usage: ControllerLoadUsage[]
}

export type RelayLoad = 'misting' | 'ventilation'

export interface LoadUsage {
  hours: number
  switches: number
}

// Giờ chạy và số lần bật tắt của bơm, quạt một bộ điều khiển kể từ lần bảo trì trước
export interface ControllerLoadUsage {
  device_id: string
  simulated?: boolean
  misting: LoadUsage
  ventilation: LoadUsage
}

// GET /analytics/env/compare — số đo trung bình của từng Zone trong khoảng; metrics null khi Zone chưa có số đo
export interface EnvCompareZone {
  zoneId: string
  zoneName: string
  thresholds: Thresholds
  // $avg của backend trả null khi không mẫu nào có trường đó trong khoảng
  metrics: {
    temperature: number | null
    humidity: number | null
    light_lux: number | null
    nh3_ppm: number | null
    co2_ppm: number | null
    anomalyCount: number
    sampleCount: number
  } | null
}

export interface EnvCompareResult {
  range: AnalyticsRange
  zones: EnvCompareZone[]
}

// GET /analytics/energy — ước tính từ dòng đo, không phải số công tơ; null = tải không có dòng đo
export interface EnergyMonth {
  month: string
  misting_kwh: number | null
  ventilation_kwh: number | null
}

export interface EnergyEstimate {
  house_id: string
  from: string
  to: string
  supply_voltage: { misting: number; ventilation: number }
  estimated: boolean
  months: EnergyMonth[]
  total: { misting_kwh: number | null; ventilation_kwh: number | null; total_kwh: number | null }
}

// GET /analytics/autonomy — % thời gian mọi relay ở AUTO (ANALYTICS-FR-011)
export interface AutonomyResult {
  range: AnalyticsRange
  from: string
  to: string
  auto_mode_pct: number | null
  manual_minutes: number
  override_count: number
}

export interface ForecastPoint {
  timestamp: string
  value: number
}

// Dự báo 60 phút của một chỉ số (ANALYTICS-FR-009): 6 giờ đã qua, 12 điểm 5 phút tới, sai số kiểm lại 30/60 phút
export interface MetricForecast {
  history: ForecastPoint[]
  forecast: ForecastPoint[]
  alpha: number
  beta: number
  mae30: number | null
  mae60: number | null
}

export type ForecastMetric = 'humidity' | 'temperature'

// Chỉ số còn trong ngưỡng nhưng dự báo vượt trong 60 phút tới: chiều vượt, ngưỡng, giá trị và số phút tới lúc vượt
export interface PredictedBreach {
  metric: ForecastMetric
  direction: 'above' | 'below'
  limit: number
  value: number
  minutes_ahead: number
}

// GET /analytics/forecast — chỉ số null khi chưa đủ 2 giờ dữ liệu hoặc số cuối quá cũ
export interface ForecastResult {
  horizonMinutes: number
  bucketMinutes: number
  humidity: MetricForecast | null
  temperature: MetricForecast | null
  // Ngưỡng của Zone mà dự báo so vào
  thresholds: Record<ForecastMetric, { min: number; max: number }>
  predicted: PredictedBreach | null
}

// Ba hệ số được gợi ý (ANALYTICS-FR-010); chu kỳ điều khiển chỉ có khi gợi ý nhằm giảm đóng cắt (BR-48)
export type SuggestedTuning = Pick<FuzzyTuning, 'fuzzy_humidity_band' | 'fuzzy_temp_band' | 'fuzzy_fan_dry_level'> &
  Partial<Pick<FuzzyTuning, 'fuzzy_window_sec'>>

// GET /analytics/control/suggestion — chỉ đọc; suggestion null thì reason nói lý do
export interface ControlSuggestion {
  current: FuzzyTuning
  model: { r2: number; samples: number; days: number } | null
  suggestion: SuggestedTuning | null
  reason: string | null
  predicted?: {
    in_range_now: number
    in_range_suggested: number
    misting_now: number
    misting_suggested: number
    // Số lần bật tắt mỗi ngày và chu kỳ ngắn dự kiến, hiện tại / gợi ý (BR-48)
    switches_misting_now?: number
    switches_misting_suggested?: number
    switches_ventilation_now?: number
    switches_ventilation_suggested?: number
    short_cycles_now?: number
    short_cycles_suggested?: number
  }
}

// Nguyên nhân một lần đổi relay (ENV-FR-031) — khớp enum cause của GET /analytics/relay-log
export type RelayChangeCause = 'AUTO' | 'MANUAL' | 'OVERRIDE_END' | 'SAFE_STATE' | 'MISTING_LATCH'

// Một lần đổi relay trong nhật ký, mới nhất trước; AUTO kèm số đo và nhu cầu lúc đổi, MANUAL kèm người chỉnh và hạn
export interface RelayChange {
  _id: string
  node_id: string
  device_id?: string | null
  at: string
  relay: 'misting' | 'ventilation' | 'speaker'
  state: boolean
  mode: 'AUTO' | 'MANUAL'
  cause: RelayChangeCause
  temperature?: number | null
  humidity?: number | null
  demand_pct?: number | null
  compensation_pct?: number | null
  override?: { by_name?: string | null; expires_at: string } | null
}

// Số lần đóng cắt một giờ của một relay (ANALYTICS-FR-018): auto tính vào hạn mức, manual là tay, forced là bị ép (an toàn, khoá)
export interface RelayHourCount {
  hour: string
  relay: 'misting' | 'ventilation' | 'speaker'
  auto: number
  manual: number
  forced: number
}

export interface RelayHourlyResult {
  from: string
  to: string
  budget_per_day: { misting: number; ventilation: number }
  hours: RelayHourCount[]
  // Các khoảng Bộ điều khiển mất kết nối, không có dòng nào
  offline: { device_id?: string | null; from: string; to?: string | null }[]
}

// Rà soát đóng cắt một relay của một Bộ điều khiển trong ngày (ANALYTICS-FR-019, BR-48)
export interface SwitchingReviewRelay {
  node_id: string
  device_id?: string | null
  relay: 'misting' | 'ventilation'
  switches: number
  by_cause: Partial<Record<RelayChangeCause, number>>
  auto_switches: number
  budget: number
  over_budget: boolean
  on_sec: number
  short_cycles: number
}

export interface SwitchingReviewResult {
  date: string
  from: string
  to: string
  budget_per_day: { misting: number; ventilation: number }
  needs_review: boolean
  relays: SwitchingReviewRelay[]
  // Đề xuất hệ số job rà soát mở cho ngày đó; không có thì reason nói vì sao
  proposal?: CoefficientProposal | null
  reason?: string | null
}
