import type { SiteCause } from './alert.types'
import type { Role } from './auth.types'

// Thành viên farm: FARM_OWNER = đồng sở hữu, DOMAIN_EXPERT = chuyên gia, FARM_TECHNICIAN = kỹ thuật viên nhà yến (G-20);
// member cũ không có role → đồng sở hữu
export interface FarmMember {
  user_id: string
  is_primary: boolean
  role?: Extract<Role, 'FARM_OWNER' | 'DOMAIN_EXPERT' | 'FARM_TECHNICIAN'>
  joined_at: string
  // Chỉ có ở GET /farms/{id} (tên người xác nhận, người phán quyết cảnh báo)
  full_name?: string
  // Chỉ có ở GET /farms/{id} khi người xem là Farm Owner (chuyên gia không thấy email thành viên khác)
  email?: string
}
// Toạ độ GPS của farm (FARM-FR-001, A-5): vĩ độ −90…90, kinh độ −180…180
export interface Coordinates {
  lat: number
  lng: number
}
export interface Farm {
  _id: string
  name: string
  address: string
  // Bắt buộc khi tạo từ A-5; farm tạo trước đó có thể chưa có
  coordinates?: Coordinates
  owner_id: string
  // Chỉ có ở GET /farms: farm có ít nhất một Domain Expert còn hoạt động (chuyên gia bị khoá không tính, BR-22)
  has_active_expert?: boolean
  members: FarmMember[]
  created_at: string
}
// Tham số đếm chim theo nhà yến (EXPERT-FR-008) — backend dùng, không gửi thiết bị
export interface BirdCountTuning {
  return_rate_drop_pct?: number
}
// Giai đoạn nhà (FARM-FR-014, BR-46): đang dẫn dụ thì không xét chỉ số đàn, không báo LOW_RETURN_RATE
export type HouseStage = 'ATTRACTING' | 'OCCUPIED'
// Kỹ thuật viên được giao nhà (AUTH-FR-013): tối đa một người chính
export interface HouseTechnician {
  user_id: string
  primary: boolean
}
// Nhà người gọi đã ghim, theo thứ tự ghim (GET /farms/houses/pinned)
export interface PinnedHouses {
  house_ids: string[]
}

export interface House {
  _id: string
  farm_id: string
  name: string
  floors: number
  description?: string
  bird_count_tuning?: BirdCountTuning
  // Backend mặc định OCCUPIED; nhà tạo trước FARM-FR-014 có thể chưa có
  stage?: HouseStage
  technicians?: HouseTechnician[]
  // Lịch trực theo tuần (AUTH-FR-014): chủ trại nhận cả lịch, kỹ thuật viên chỉ ca của mình, chuyên gia không có trường này
  roster?: RosterShift[]
}

// Một ca trực của nhà (AUTH-FR-014): weekdays 0 = Chủ nhật … 6 = thứ Bảy; giờ "HH:mm" giờ Việt Nam, end trước start là ca qua
// nửa đêm, tính cho ngày bắt đầu
export interface RosterShift {
  technician_id: string
  role: 'PRIMARY' | 'BACKUP'
  weekdays: number[]
  start: string
  end: string
}
export interface Thresholds {
  temp_min: number
  temp_max: number
  humidity_min: number
  humidity_max: number
  light_max: number
  nh3_max: number
  co2_max: number
}
// Hệ số bộ điều khiển fuzzy của Zone (ENV-FR-021) — tên field = key MQTT config/update
export interface FuzzyTuning {
  fuzzy_humidity_band?: number
  fuzzy_temp_band?: number
  fuzzy_fan_dry_level?: number
  fuzzy_window_sec?: number
  fuzzy_input_filter?: boolean
}
// Tham số phát hiện theo Zone (EXPERT-FR-008) — chuyên gia chỉnh, gửi xuống ESP32
export interface DetectionTuning {
  noise_margin_db?: number
  noise_min_sec?: number
  pump_dry_on_sec?: number
  pump_dry_min_rise_pct?: number
  speaker_drop_pct?: number
}
// Một lần đổi hệ số fuzzy của zone (Zone.fuzzy_tuning_history trong api-spec); changed_by là id, không có tên
export interface FuzzyTuningHistoryEntry {
  changed_by: string
  changed_by_role?: Role
  changed_at: string
  old_values: Partial<FuzzyTuning>
  new_values: Partial<FuzzyTuning>
}
export interface Zone {
  _id: string
  house_id: string
  name: string
  floor: number
  thresholds: Thresholds
  // Lịch sử đổi ngưỡng (api-spec Zone.threshold_history): lần mới nhất cho biết ai đặt ngưỡng đang áp
  threshold_history?: ZoneThresholdHistoryEntry[]
  fuzzy_tuning?: FuzzyTuning
  fuzzy_tuning_history?: FuzzyTuningHistoryEntry[]
  detection_tuning?: DetectionTuning
}
export interface ZoneThresholdHistoryEntry {
  changed_by?: string
  changed_at?: string
  source?: 'MANUAL' | 'RESET_TO_DEFAULT'
  changed_by_role?: Role
}
// Body tạo farm (POST /farms): cả 3 trường bắt buộc
export interface CreateFarmPayload {
  name: string
  address: string
  coordinates: Coordinates
}
// Body sửa farm (PUT /farms/{id}): gửi trường nào sửa trường đó
export type UpdateFarmPayload = Partial<CreateFarmPayload>
// Body tạo nhà yến (POST /farms/{id}/houses)
export interface CreateHousePayload {
  name: string
  floors?: number
  description?: string
}
// Body tạo zone (POST /farms/houses/{houseId}/zones): ngưỡng mặc định do backend chép vào
export interface CreateZonePayload {
  name: string
  floor?: number
}
// Body sửa nhà (PUT /farms/houses/{houseId}, FARM-FR-002): gửi trường nào đổi trường đó
export type UpdateHousePayload = Partial<CreateHousePayload>
// Body sửa zone (PUT /farms/zones/{zoneId}, FARM-FR-002)
export type UpdateZonePayload = Partial<CreateZonePayload>
// Luật bù phun sương theo thời tiết của nhà (ENV-FR-030, BR-38): dự báo 2 giờ tới vượt ngưỡng thì cộng offset vào mức phun
export type WeatherMetric = 'temperature' | 'humidity' | 'rain'
export interface WeatherRule {
  // Có khi luật đã lưu; luật mới không gửi
  _id?: string
  metric: WeatherMetric
  // Nhiệt độ tối đa ≥ min °C, độ ẩm ngoài trời tối đa ≥ min %, tổng mưa ≥ min mm
  min: number
  // Điểm % cộng vào mức phun, −10…+10 và khác 0
  offset_pct: number
  // Thời hạn của một lần bù, 1–120 phút
  duration_min: number
  active: boolean
}
// Bộ luật Farm Owner gửi trên farm có chuyên gia (BR-22, BR-38): chỉ chạy khi chuyên gia duyệt
export interface WeatherRulesProposal {
  rules: WeatherRule[]
  proposed_by: string
  proposed_at: string
}
// GET /farms/houses/{houseId}/weather-rules: luật, đề xuất đang chờ (null khi không có) và lần bù gần nhất (null khi chưa bù)
export interface WeatherRulesView {
  house_id: string
  rules: WeatherRule[]
  proposal: WeatherRulesProposal | null
  last_compensation: {
    rule_id: string
    offset_pct: number
    sent_at: string
    expires_at: string
    forecast: { temperature_max: number | null; humidity_max: number | null; rain_mm: number | null }
  } | null
}
// Lịch đếm chim của nhà (VISION-FR-019, BR-13): khung giờ VN 'HH:mm', nửa mở [start, end)
export interface CountingTimeWindow {
  start: string
  end: string
}
export interface CountingDayWindows {
  morning: CountingTimeWindow
  evening: CountingTimeWindow
}
// Hồ sơ theo mùa: khoảng ngày trong năm 'MM-DD', tính cả hai đầu; from sau to là khoảng vắt qua năm mới
export interface SeasonalCountingProfile extends CountingDayWindows {
  name: string
  from: string
  to: string
}
// Khung tạm cho những ngày cụ thể 'YYYY-MM-DD', thắng hồ sơ theo mùa
export interface TemporaryCountingWindow extends CountingDayWindows {
  from: string
  to: string
}
export interface CountingSchedule {
  // Khung mặc định riêng của nhà, thay khung hệ thống cho ngày không thuộc hồ sơ hay khung tạm; null = dùng khung hệ thống
  default_windows?: CountingDayWindows | null
  profiles: SeasonalCountingProfile[]
  temporary: TemporaryCountingWindow[]
}
export type CountingWindowSource = 'TEMPORARY' | 'PROFILE' | 'DEFAULT'
// GET /farms/houses/{houseId}/counting-schedule
export interface CountingScheduleView {
  house_id: string
  schedule: CountingSchedule
  // Lần sửa gần nhất áp từ ngày này; null khi chưa đặt lịch
  effective_from: string | null
  // Khung áp cho ngày không thuộc hồ sơ hay khung tạm: khung riêng của nhà nếu đã đặt, không thì khung hệ thống
  default_windows: CountingDayWindows
  // Khung hệ thống (BR-13), để quay về khi bỏ khung riêng của nhà
  system_default_windows?: CountingDayWindows
  // Khung đang áp hôm nay (giờ VN)
  today: CountingAppliedDay
  // Khung sẽ áp ngày mai: lịch sửa hôm nay áp từ ngày mai
  tomorrow?: CountingAppliedDay
  // Các lần sửa lịch, cũ trước
  history?: CountingScheduleHistoryEntry[]
}
// Khung áp cho một ngày (giờ VN) và nguồn của khung đó
export type CountingAppliedDay = CountingDayWindows & { date: string; source: CountingWindowSource }
// Một lần sửa lịch đếm: áp từ ngày nào, ai sửa (id và vai trò), lúc nào, cả lịch lúc đó
export interface CountingScheduleHistoryEntry {
  effective_from: string
  changed_by: string
  changed_by_role?: Role
  changed_at: string
  schedule: CountingSchedule
}
// Mức của các chỉ số sức khỏe của nhà (BR-28): "nhẹ" và "rõ" của thời gian trong ngưỡng, giờ không khí vượt ngưỡng, đợt tiếng ồn
export interface HealthLevels {
  in_range_slight_pct: number
  in_range_clear_pct: number
  air_slight_h: number
  air_clear_h: number
  noise_slight: number
  noise_clear: number
}
// GET /farms/houses/{houseId}/health-levels: can_edit do backend quyết (chuyên gia, chủ trại khi farm chưa có chuyên gia — BR-22)
export interface HouseHealthLevelsView {
  house_id: string
  health_levels: HealthLevels
  defaults: HealthLevels
  can_edit: boolean
}
// Một nhà trong tổng quan farm (ANALYTICS-FR-015): trạng thái ngày hôm nay (null kèm lý do khi chưa tính hoặc thiếu dữ liệu)
export interface HouseOverview {
  house_id: string
  name: string
  stage: HouseStage
  status: 'GOOD' | 'WATCH' | 'ACTION' | null
  status_reason: 'NOT_COMPUTED' | 'INSUFFICIENT_DATA' | null
  open_alerts: number
  open_work_orders: number
  latest_return_rate: { date: string; value: number } | null
  simulated: boolean
}
// GET /farms/{id}/overview; date là ngày hôm nay giờ VN
export interface FarmOverview {
  farm_id: string
  date: string
  houses: HouseOverview[]
}
// Chỉ số sắp xếp được của so sánh nhà (ANALYTICS-FR-016, api-spec `sort`)
export type ComparisonSortKey =
  | 'name'
  | 'time_in_range_pct'
  | 'good_days_pct'
  | 'return_rate_avg'
  | 'flock_trend_pct'
  | 'alerts_raised'
  | 'alerts_open'
  | 'mttr_min'
  | 'energy_kwh'
  | 'last_cycle_yield_g'
export type SortOrder = 'asc' | 'desc'
// Một nhà trong so sánh: không có điểm tổng hay xếp hạng; null là chưa có số
export interface HouseComparisonRow {
  house_id: string
  name: string
  time_in_range_pct: number | null
  good_days_pct: number | null
  return_rate_avg: number | null
  flock_trend_pct: number | null
  alerts_raised: number
  alerts_open: number
  mttr_min: number | null
  energy_kwh: number | null
  energy: { misting_kwh: number | null; ventilation_kwh: number | null }
  last_cycle_yield_g: number | null
  // Số lần mỗi nguyên nhân tìm thấy tại chỗ trong kỳ (ALERT-FR-018, BR-44); chỉ có nguyên nhân đã gặp, không dùng để sắp
  site_causes?: Partial<Record<SiteCause, number>>
  simulated: boolean
}
// GET /farms/{id}/comparison — Farm Owner và Domain Expert
export interface HouseComparison {
  farm_id: string
  from: string
  to: string
  days: number
  sort: ComparisonSortKey
  order: SortOrder
  rows: HouseComparisonRow[]
}
export type WeatherCondition = 'CLEAR' | 'PARTLY_CLOUDY' | 'CLOUDY' | 'FOG' | 'DRIZZLE' | 'RAIN' | 'THUNDERSTORM' | 'OTHER'
// Trời hiện tại ở toạ độ farm, lấy từ Open-Meteo
export interface CurrentWeather {
  observed_at: string
  condition: WeatherCondition
  is_raining: boolean
  is_day: boolean
  temperature_c: number | null
  humidity_pct: number | null
  precipitation_mm: number | null
  cloud_cover_pct: number | null
}
// GET /farms/houses/{houseId}/weather/current — weather null khi farm chưa có toạ độ hoặc chưa lấy được, không bao giờ là số 0
export interface CurrentWeatherResult {
  house_id: string
  weather: CurrentWeather | null
  reason?: 'NO_COORDINATES' | 'UNAVAILABLE'
}
// Một dòng của sheet lịch sử sửa (vòng đếm, lịch đếm): việc đã làm, dòng phụ (vai trò · lúc sửa), tóm tắt bên phải
export interface ChangeHistoryEntry {
  key: string
  title: string
  caption: string
  trailing?: string
}
