import type { Role } from './auth.types'

// Trạng thái sức khỏe theo ngày và báo cáo theo nhà yến (MF-06: ANALYTICS-FR-012, EXPERT-FR-005/006/012, BR-28…31)
export interface ExpertConclusion {
  text: string
  by: { _id: string; full_name: string }
  at: string
  // Lần sửa gần nhất của tác giả (EXPERT-FR-006)
  edited_at?: string | null
}
// Mức người chấm chọn (EXPERT-FR-012)
export type HealthRatingValue = 'GOOD' | 'WATCH' | 'ACTION'
// Trạng thái ngày do hệ thống tính (BR-29)
export type HealthDayStatus = HealthRatingValue | 'INSUFFICIENT_DATA'
// Trạng thái chấm của chính người gọi (SM-18); null khi người gọi không phải người chấm
export type MyRatingState = 'PENDING' | 'RATED' | 'SKIPPED' | 'EXPIRED'
// 4 nguồn của trạng thái ngày (BR-28)
export type HealthSource = 'environment' | 'air' | 'flock' | 'noise'
// Mức của một nguồn; null khi nguồn không đủ dữ liệu
export type HealthIndicatorLevel = 'NORMAL' | 'SLIGHT' | 'CLEAR'
export interface HealthIndicator {
  // environment: % thời gian trong ngưỡng; air: giờ vượt ngưỡng; flock: % tỷ lệ chim về giảm; noise: số đợt
  value: number | null
  level: HealthIndicatorLevel | null
  details?: Record<string, unknown>
}
export type HealthReasonCode =
  | 'ALL_NORMAL'
  | 'MISSING_DATA'
  | 'NOT_ASSESSED'
  | 'ENV_IN_RANGE'
  | 'AIR_OVER_LIMIT'
  | 'FLOCK_DROP'
  | 'FLOCK_NO_BASELINE'
  | 'NOISE_EPISODES'
  | 'WEATHER_UNAVAILABLE'
  | 'RAIN_DOWNGRADE'
  | 'ATTRACTING_STAGE'
// Một lý do của trạng thái ngày, dạng mã + số liệu để app tự dịch (schema HealthReason)
export interface HealthReason {
  code: HealthReasonCode
  source: HealthSource | null
  level: 'SLIGHT' | 'CLEAR' | null
  values: Record<string, unknown>
}
export interface HealthDayWeather {
  temperature_min: number | null
  temperature_max: number | null
  humidity_avg: number | null
  precipitation_mm: number | null
  hours: number
}
// Điểm của một người chấm, kèm ảnh chụp trạng thái lúc chấm
// Vai trò của người chấm: Farm Owner, Farm Technician (BR-31); DOMAIN_EXPERT chỉ còn ở điểm chấm cũ trước Report 3 4.2.0
export type HealthRaterRole = Extract<Role, 'FARM_OWNER' | 'FARM_TECHNICIAN' | 'DOMAIN_EXPERT'>
export interface HealthDayRating {
  _id: string
  by: { _id: string; full_name: string | null }
  role: HealthRaterRole
  outcome: 'RATED' | 'SKIPPED'
  rating: HealthRatingValue | null
  note: string | null
  at: string
  snapshot?: { status: HealthDayStatus; reasons: HealthReason[] }
}
// Trạng thái 1 ngày của 1 nhà (HouseHealthDay): đủ mọi trường kể cả khi người gọi còn PENDING (BR-31, Report 3 4.2.14)
export interface HouseHealthDay {
  _id: string
  house_id: string
  house_name: string
  farm_id: string
  // YYYY-MM-DD giờ Việt Nam
  date: string
  weather: HealthDayWeather | null
  computed_at?: string
  // null: người gọi không phải người chấm (Domain Expert)
  my_rating_state: MyRatingState | null
  rating_deadline: string
  indicators: Partial<Record<HealthSource, HealthIndicator>>
  completeness: Partial<Record<HealthSource, boolean>>
  current_status: HealthDayStatus
  current_reasons: HealthReason[]
  ratings: HealthDayRating[]
}
export type HouseHealthReportKind = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM'
// Phần tóm tắt một báo cáo theo nhà (danh sách)
export interface HouseHealthReportSummary {
  _id: string
  farm_id: string
  house_id: string
  house_name: string
  kind: HouseHealthReportKind
  // YYYY-MM-DD giờ Việt Nam, tính cả hai đầu
  period_start: string
  period_end: string
  generated_at: string
  has_conclusion: boolean
}
// Mục của một Zone trong báo cáo theo nhà
export interface HealthReportZoneSection {
  zone_id: string
  zone_name: string
  sample_count: number
  temp_in_range_pct: number | null
  humidity_in_range_pct: number | null
  auto_mode_pct: number | null
  misting_switches: number
  ventilation_switches: number
  alerts_by_type: Partial<Record<string, number>>
  inferred_alerts?: { confirmed: number; dismissed: number; pending: number }
  device_faults?: Partial<Record<string, number>>
  nh3_avg: number | null
  nh3_max: number | null
  co2_avg: number | null
  co2_max: number | null
}
// Báo cáo sức khỏe 1 nhà trong 1 kỳ (HouseHealthReport)
export interface HouseHealthReport extends HouseHealthReportSummary {
  house_metrics?: {
    return_rate_trend: { date: string; return_rate: number | null; complete: boolean }[]
    avg_return_rate: number | null
    weather: {
      temperature_min: number | null
      temperature_max: number | null
      humidity_avg: number | null
      precipitation_mm: number | null
      rain_days: number
    } | null
  }
  zone_sections?: HealthReportZoneSection[]
  days?: HouseHealthDay[]
  status_counts?: Partial<Record<HealthDayStatus, number>>
  expert_conclusion: ExpertConclusion | null
  // BR-22 — lần Farm Owner nhắc chuyên gia viết kết luận; mỗi báo cáo một lần
  expert_reminded_at?: string | null
}
// Một lượt chấm lệch với trạng thái hệ thống lúc chấm (EXPERT-FR-022, BR-31)
export interface HealthDisagreementItem {
  assessor: { full_name: string | null; role: Extract<Role, 'FARM_OWNER' | 'FARM_TECHNICIAN'> }
  rating: HealthRatingValue
  snapshot_status: HealthRatingValue
  snapshot_reasons: HealthReason[]
  // Mức từng nguồn lúc chấm; nguồn không xét thì null hoặc không có
  snapshot_levels?: Partial<Record<HealthSource, HealthIndicatorLevel | null>>
  note: string | null
  at: string
}
// Một ngày có ít nhất một lượt chấm lệch
export interface HealthDisagreementDay {
  day_id: string
  house_id: string
  house_name: string
  // 'YYYY-MM-DD' giờ VN
  date: string
  current_status: HealthDayStatus
  current_reasons: HealthReason[]
  // Bốn chỉ số thực đo của ngày
  indicators?: Partial<Record<HealthSource, HealthIndicator>>
  disagreements: HealthDisagreementItem[]
}
// GET /health-reports/disagreements
export interface HealthDisagreementsResponse {
  from: string
  to: string
  days: HealthDisagreementDay[]
}
// GET /health-reports/evaluation (ANALYTICS-FR-014, NFR-14): mọi tỷ lệ là số 0–1, null khi chưa đủ dữ liệu để tính
export interface HealthEvaluation {
  from: string
  to: string
  // Số cặp (ngày × người chấm) đưa vào độ khớp
  rated_count: number
  insufficient_data_count: number
  // Tỷ lệ khớp kèm khoảng tin cậy Wilson 95 %
  agreement: { value: number; ci_low: number; ci_high: number } | null
  weighted_kappa: number | null
  gwet_ac1: number | null
  // Trong các lần người chấm cho Tốt, phần trạng thái gộp hoặc từng nguồn báo khác Tốt
  false_alarm_rate: Record<'combined' | HealthSource, number | null>
}
// Tỷ lệ báo động giả theo nguồn: trong các lần người chấm cho Tốt, phần hệ thống (gộp hoặc từng nguồn) báo khác Tốt
export interface HealthFalseAlarmRate {
  combined: number | null
  environment: number | null
  air: number | null
  flock: number | null
  noise: number | null
}
