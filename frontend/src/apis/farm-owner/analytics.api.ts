import api from '@/lib/axios'
import type { ApiResponse, ControlMode, EnergyEstimate, FlockPeriod, FuzzyTuning, RelayChangeCause, RelayName, Thresholds } from '@/types'
import type { CoefficientProposal, FuzzyPredictedImpact } from '@/types/expert/reviews.types'

export type AnalyticsRange = '1h' | '6h' | '24h' | '7d' | '30d'

export interface EnvSummaryPoint {
  timestamp: string
  temperature?: number; humidity?: number; light_lux?: number
  nh3_ppm?: number; co2_ppm?: number; sound_db?: number
  anomalyCount: number; sampleCount: number
}

export interface EnvSummaryStats {
  temp_min?: number; temp_max?: number; temp_avg?: number
  humidity_min?: number; humidity_max?: number; humidity_avg?: number
  // số đo khí cao nhất của khoảng (biểu đồ chỉ vẽ trung bình theo bucket)
  nh3_max?: number; co2_max?: number
  anomalyCount: number; total: number
}

// thời tiết ngoài trời của farm, cùng mốc bucket với số đo trong nhà
export interface OutdoorWeatherPoint {
  timestamp: string
  temperature: number | null; humidity: number | null; precipitation_mm: number | null
}

export interface EnvSummaryResponse {
  range: AnalyticsRange; from: string; to: string; bucketMs: number
  series: EnvSummaryPoint[]
  stats: EnvSummaryStats | null
  outdoor: OutdoorWeatherPoint[]
}

export interface EnvCompareZone {
  zoneId: string; zoneName: string; thresholds: Thresholds
  metrics: {
    temperature?: number; humidity?: number; light_lux?: number
    nh3_ppm?: number; co2_ppm?: number; anomalyCount: number; sampleCount: number
  } | null
}

export interface EnvCompareResponse {
  range: AnalyticsRange
  zones: EnvCompareZone[]
}

// Số đếm 1 ngày giờ Việt Nam của cả nhà yến; các trường thêm ở để tuỳ chọn cho dữ liệu cũ
export interface BirdCountDailyRecord {
  date: string; morning_exit: number; evening_entry: number; return_rate: number | null
  morning_entry?: number; evening_exit?: number
  net_exit?: number; net_entry?: number
  has_morning?: boolean; has_evening?: boolean
}

// số chim qua vạch đếm trong 1 khoảng 5 phút, cộng mọi camera của nhà yến
export interface BirdCountBucket {
  bucket_start: string; entry_count: number; exit_count: number
}

export interface BirdCountBucketsResponse {
  house_id: string; from: string; to: string
  buckets: BirdCountBucket[]
}

// số đếm hôm nay của nhà yến, updated_at null khi hôm nay chưa có tin
export interface BirdCountCurrentResponse extends Required<BirdCountDailyRecord> {
  house_id: string
  updated_at: string | null
}

export interface BirdCountTrendsResponse {
  days: number
  records: BirdCountDailyRecord[]
  avg_return_rate: number | null
  latest_return_rate: number | null
  drop_percent: number | null
  // Mức giảm coi là đáng kể của nhà yến (return_rate_drop_pct, Domain Expert chỉnh —)
  drop_threshold_pct: number
  is_significant_drop: boolean
  // số chim ra buổi sáng trung bình theo tuần và tháng; ngày thiếu phiên không tính
  flock_trend?: { weekly: FlockPeriod[]; monthly: FlockPeriod[] }
}

// tỷ lệ thời gian tự động, tính từ lịch sử can thiệp tay
export interface AutonomyResponse {
  range: AnalyticsRange; from: string; to: string
  auto_mode_pct: number | null
  manual_minutes: number
  override_count: number
}

export interface EnvBirdCorrelationPoint {
  date: string; avg_temperature: number; max_temperature: number
  avg_humidity: number; return_rate: number | null
}

export interface EnvBirdCorrelationResponse {
  days: number
  points: EnvBirdCorrelationPoint[]
  note?: string
}

// hiệu quả bộ điều khiển mờ (chỉ mẫu từ firmware ≥ 1.1.0)
export interface ControlPerformancePoint {
  timestamp: string
  humidity?: number | null; temperature?: number | null
  misting_pct?: number | null; ventilation_pct?: number | null
}

export interface ControlPerformanceStats {
  sampleCount: number
  humidityInRangePct: number | null; temperatureInRangePct: number | null
  mistingAvgPct: number | null; ventilationAvgPct: number | null
  // null khi dữ liệu < 15 phút: chưa đủ để quy ra /giờ
  mistingSwitchesPerHour: number | null; ventilationSwitchesPerHour: number | null
}

export interface ControlPerformanceResponse {
  range: AnalyticsRange; from: string; to: string; bucketMs: number
  thresholds: Pick<Thresholds, 'humidity_min' | 'humidity_max' | 'temp_min' | 'temp_max'>
  fuzzy_tuning: FuzzyTuning
  tuning_changes: Array<{ changed_at: string; new_values: Partial<FuzzyTuning> }>
  series: ControlPerformancePoint[]
  stats: ControlPerformanceStats | null
  // mốc bảo trì theo thời gian chạy + tiến độ từng thiết bị (từ lần bảo trì trước)
  service_limits: Record<'misting' | 'ventilation', { hours: number; switches: number }>
  relay_usage: Array<{
    device_id: string
    simulated?: boolean
    misting: { hours: number; switches: number }
    ventilation: { hours: number; switches: number }
  }>
}

// dự báo 60 phút tới (Holt trend tắt dần), sai số đánh giá lùi
export interface MetricForecast {
  history: Array<{ timestamp: string; value: number }>
  forecast: Array<{ timestamp: string; value: number }>
  alpha: number; beta: number
  mae30: number | null; mae60: number | null
}

export interface ForecastResponse {
  horizonMinutes: number; bucketMinutes: number
  humidity: MetricForecast | null
  temperature: MetricForecast | null
  thresholds: Record<'humidity' | 'temperature', { min: number; max: number }>
  predicted: { metric: 'humidity' | 'temperature'; direction: 'above' | 'below'; limit: number; value: number; minutes_ahead: number } | null
}

// Một lần đổi relay của Zone (ENV-FR-031), mới nhất trước
export interface RelayLogEntry {
  _id: string; node_id: string; device_id: string | null; at: string
  relay: RelayName; state: boolean; mode: ControlMode; cause: RelayChangeCause
  temperature: number | null; humidity: number | null; demand_pct: number | null; compensation_pct: number | null
  override: { by_name: string | null; expires_at: string } | null
}

export interface RelayLogQuery {
  zoneId: string; from?: string; to?: string; relay?: RelayName; cause?: RelayChangeCause; page?: number; limit?: number
}

// Số lần đổi mỗi giờ (giờ tròn UTC) của một relay: auto tính vào hạn mức, manual gồm hết chỉnh tay, forced là bị ép
export interface RelayLogHour { hour: string; relay: RelayName; auto: number; manual: number; forced: number }

// to trống: bộ điều khiển còn mất kết nối tới hết khoảng
export interface RelayOfflineSpan { device_id: string | null; from: string; to: string | null }

export interface RelayLogHourly {
  from: string; to: string
  budget_per_day: { misting: number; ventilation: number }
  hours: RelayLogHour[]
  offline: RelayOfflineSpan[]
}

// Một relay của một Bộ điều khiển trong ngày rà soát: lần tự động so với hạn mức, thời gian bật, chu kỳ ngắn
export interface SwitchingReviewRelay {
  node_id: string; device_id: string | null; relay: 'misting' | 'ventilation'
  switches: number; by_cause: Partial<Record<RelayChangeCause, number>>
  auto_switches: number; budget: number; over_budget: boolean; on_sec: number; short_cycles: number
}

// Rà soát đóng cắt một ngày của Zone (ANALYTICS-FR-019, BR-48); proposal trống thì reason nói vì sao
export interface SwitchingReview {
  date: string; from: string; to: string
  budget_per_day: { misting: number; ventilation: number }
  needs_review: boolean
  relays: SwitchingReviewRelay[]
  proposal: CoefficientProposal | null
  predicted: FuzzyPredictedImpact | null
  reason: string | null
}

// /008..010
export const analyticsApi = {
  // Không gửi from, to là 24 giờ qua; tối đa 7 ngày
  relayLog: (query: RelayLogQuery) =>
    api.get<ApiResponse<RelayLogEntry[]>>('/analytics/relay-log', { params: query }),
  relayLogHourly: (zoneId: string, range: { from?: string; to?: string }) =>
    api.get<ApiResponse<RelayLogHourly>>('/analytics/relay-log/hourly', { params: { zoneId, ...range } }),
  // date yyyy-mm-dd giờ Việt Nam, thiếu là hôm qua; ngày tương lai → 400
  switchingReview: (zoneId: string, date: string) =>
    api.get<ApiResponse<SwitchingReview>>('/analytics/switching-review', { params: { zoneId, date } }),
  autonomy: (zoneId: string, range: AnalyticsRange) =>
    api.get<ApiResponse<AutonomyResponse>>('/analytics/autonomy', { params: { zoneId, range } }),
  forecast: (zoneId: string) =>
    api.get<ApiResponse<ForecastResponse>>('/analytics/forecast', { params: { zoneId } }),
  controlPerformance: (zoneId: string, range: AnalyticsRange) =>
    api.get<ApiResponse<ControlPerformanceResponse>>('/analytics/control/performance', { params: { zoneId, range } }),
  envSummary: (zoneId: string, range: AnalyticsRange) =>
    api.get<ApiResponse<EnvSummaryResponse>>('/analytics/env/summary', { params: { zoneId, range } }),
  envCompare: (zoneIds: string[], range: AnalyticsRange) =>
    api.get<ApiResponse<EnvCompareResponse>>('/analytics/env/compare', { params: { zoneIds: zoneIds.join(','), range } }),
  // Đếm chim theo nhà yến: houseId thay cho zoneId cũ
  houseBirdCountTrends: (houseId: string, days = 30) =>
    api.get<ApiResponse<BirdCountTrendsResponse>>('/analytics/bird-count/trends', { params: { houseId, days } }),
  houseBirdCountBuckets: (houseId: string, params?: { from?: string; to?: string }) =>
    api.get<ApiResponse<BirdCountBucketsResponse>>('/analytics/bird-count/buckets', { params: { houseId, ...params } }),
  houseBirdCountCurrent: (houseId: string) =>
    api.get<ApiResponse<BirdCountCurrentResponse>>('/analytics/bird-count/current', { params: { houseId } }),
  // điện năng ước tính của bơm và quạt theo tháng; mặc định 90 ngày gần nhất
  energy: (houseId: string) =>
    api.get<ApiResponse<EnergyEstimate>>('/analytics/energy', { params: { houseId } }),
  correlation: (zoneId: string, days = 30) =>
    api.get<ApiResponse<EnvBirdCorrelationResponse>>('/analytics/correlation', { params: { zoneId, days } }),
}
