import type { Role } from './auth.types'

// Khớp backend/src/types/domain.types.ts — PENDING: đã đăng ký nhưng chưa gửi heartbeat đầu tiên; chỉ 3 trạng thái kết nối (Report 3 §6.6)
export type DeviceStatus = 'PENDING' | 'ONLINE' | 'OFFLINE'

// Đồng bộ cấu hình của controller (ENV-FR-027, Report 3 §6.12) — cùng ConfigSyncState ở backend/src/types/domain.types.ts
export type ConfigSyncState = 'PENDING' | 'APPLIED' | 'MISMATCH' | 'UNKNOWN'
export type ControlMode = 'AUTO' | 'MANUAL'

// Relay IN1 phun sương, IN2 loa ru, IN3 quạt — khớp backend; IN4 dự phòng, đã bỏ sưởi (Report 3 §8)
export interface RelayStates {
  misting: boolean
  speaker: boolean
  ventilation: boolean
}

// Chế độ và hạn của một relay (BR-20) — khớp RelayOverride trong api-spec
export interface RelayOverride {
  mode: ControlMode
  // Chỉ có khi mode = MANUAL
  override_expiry?: string
  // ID người bật tay; thiết bị tự báo MANUAL thì không có
  override_by?: string
}

// Giờ chạy, số lần đóng cắt của một tải — khớp RelayUsage trong api-spec
export interface RelayUsage {
  on_hours?: number
  switches?: number
  since_service_hours?: number
  since_service_switches?: number
}

// Một khung giờ phát loa ru: giờ tròn "HH:00", kết thúc tối đa "24:00" (giới hạn firmware)
export interface SpeakerWindow {
  start: string
  end: string
}

// PUT /devices/sensor-nodes/{id}/speaker-schedule (ENV-FR-013b): bật/tắt lịch, 1–2 khung giờ, âm lượng 0–30
export interface UpdateSpeakerSchedulePayload {
  enabled: boolean
  windows: SpeakerWindow[]
  volume: number
}

// Một bài trong danh mục loa ru của controller (ENV-FR-013c, AudioTrack trong api-spec)
export interface AudioTrack {
  _id: string
  node_id: string
  // Khớp file trên thẻ SD: 2 = 0002.mp3
  track_number: number
  display_name: string
  // URL ký tạm 1 giờ, chỉ để nghe bản gốc trên web
  file_url?: string
  file_size_bytes?: number
  // Farm Owner tự đánh dấu sau khi chép tay file vào thẻ SD
  synced_to_sd: boolean
  uploaded_by?: string
  uploaded_at?: string
}

export interface SensorNode {
  _id: string
  device_id: string
  zone_id: string
  firmware_version: string
  last_heartbeat?: string
  status: DeviceStatus
  // ENV-FR-027 — APPLIED khi heartbeat báo đúng config_version của Zone; applied_config_version null khi firmware không báo
  config_sync?: ConfigSyncState
  applied_config_version?: number | null
  rssi?: number
  // FARM-FR-006 — chẩn đoán từ heartbeat: thời điểm khởi động (tính uptime), RAM trống, lý do khởi động, IP trong LAN
  booted_at?: string
  free_heap?: number
  reset_reason?: string
  ip?: string
  relay_states: RelayStates
  // Tóm tắt cả controller: MANUAL khi có ít nhất một relay đang điều khiển tay, hạn là hạn sớm nhất — chế độ thật của từng
  // relay nằm trong relays (BR-20); dữ liệu cũ chưa có relays thì dùng hai trường này cho mọi relay
  control_mode: ControlMode
  override_expiry?: string
  relays?: Partial<Record<keyof RelayStates, RelayOverride>>
  // Khung giờ phát loa ru (ENV-FR-013b), giờ dạng HH:mm
  speaker_schedule?: { enabled?: boolean; windows?: SpeakerWindow[] }
  // Loa ru (ENV-FR-013c): bài đang chọn là số file trên thẻ SD (2 = 0002.mp3), âm lượng DFPlayer 0–30
  audio?: { current_track?: number; volume?: number; playing?: boolean; loop?: boolean }
  // THREAT-FR-006 — module loa ru (DFPlayer và thẻ nhớ) trả lời được, firmware ≥ 2.4.2 báo; thiếu trường = chưa biết
  speaker_ready?: boolean
  // ALERT-FR-016, BR-45 — giờ chạy và số lần đóng cắt của bơm (misting), quạt (ventilation); since_service_* tính từ lần bảo trì
  // trước, về 0 khi Work Order phòng ngừa được duyệt
  relay_usage?: {
    misting?: RelayUsage
    ventilation?: RelayUsage
    counted_until?: string
  }
  registered_at?: string
  // Flow 1 case 8a — PENDING quá 15 phút chưa có heartbeat
  activation_overdue_at?: string | null
  // FARM-FR-008 — thời điểm gỡ (danh sách chỉ trả thiết bị đang dùng, trường này có ở bản ghi gỡ/khôi phục trả về) và node lắp thay
  decommissioned_at?: string | null
  replaced_by?: string | null
  // SYSTEM-FR-004 — thiết bị của bộ giả lập (simulator/), chép từ kho lúc đăng ký; màn nào hiện thiết bị cũng ghi rõ
  simulated?: boolean
}

// Vòng đếm khép kín quanh miệng lỗ ra vào (VISION-FR-018, CountingRing trong api-spec): 3–12 đỉnh [x, y] theo tỉ lệ khung hình
// 0–1, theo thứ tự quanh vòng; into_ring_is_exit true = chim đi vào vòng là RA
export interface CountingRing {
  points: [number, number][]
  into_ring_is_exit: boolean
}

// Một lần đổi vòng đếm của camera (api-spec CameraNode.counting_ring_history)
export interface CountingRingHistoryEntry {
  changed_by: string
  changed_by_role: string
  changed_at: string
  old_value: CountingRing | CountingRing[] | null
  new_value: CountingRing | CountingRing[]
}

// Tình trạng camera IP của camera đếm chim (CameraSourceView trong api-spec): OK đang nhận hình, NO_SOURCE chưa nhập địa chỉ,
// AUTH_FAILED sai tài khoản, UNREACHABLE không kết nối được, NO_FRAMES kết nối được nhưng không có hình
export type CameraStatus = 'OK' | 'NO_SOURCE' | 'AUTH_FAILED' | 'UNREACHABLE' | 'NO_FRAMES'

// Địa chỉ camera IP đã lưu của camera đếm chim (CameraSourceView.source): không bao giờ có mật khẩu, chỉ has_password
export interface CameraSource {
  host: string
  port: number
  username: string
  path: string
  has_password: boolean
  version: number
  updated_at: string
}

// GET/PUT /devices/camera-nodes/{id}/source (FARM-FR-004b): source null khi chưa nhập
export interface CameraSourceView {
  camera_status: CameraStatus | null
  camera_status_at: string | null
  source: CameraSource | null
}

// Thân PUT …/source: không gửi password = giữ mật khẩu cũ, chuỗi rỗng = bỏ mật khẩu
export interface UpdateCameraSourcePayload {
  host: string
  port: number
  username: string
  path: string
  password?: string
}

// Camera đếm chim ở cửa ra vào của cả nhà yến — gắn House, không gắn Zone (SRS v2.1.8)
export interface CameraNode {
  _id: string
  device_id: string
  house_id: string
  // VISION-FR-018 — các vòng đã vẽ (tối đa 4); [] hoặc không có thì nút AI dùng vòng mặc định trong config.yaml của nó
  counting_rings?: CountingRing[]
  // Vòng mặc định nút AI báo qua heartbeat; không có khi nút AI chưa báo
  default_rings?: CountingRing[]
  // Vòng đầu kèm người sửa và lúc sửa (bản ghi cũ chỉ có trường này)
  counting_ring?: (CountingRing & { updated_at?: string; updated_by?: string }) | null
  // Các lần đổi vòng, cũ trước: người sửa (id), vai trò, lúc sửa, vòng cũ / mới (bản ghi cũ là 1 vòng, bản mới là danh sách)
  counting_ring_history?: CountingRingHistoryEntry[]
  // FARM-FR-004b — tình trạng camera IP do nút AI báo trong heartbeat; null khi chưa báo
  camera_status?: CameraStatus | null
  camera_status_at?: string | null
  status: DeviceStatus
  last_heartbeat?: string
  model_version?: string
  registered_at?: string
  // Flow 1 case 8a — PENDING quá 15 phút chưa có heartbeat
  activation_overdue_at?: string | null
  // FARM-FR-008 — thời điểm gỡ, có ở bản ghi gỡ/khôi phục trả về
  decommissioned_at?: string | null
  // SYSTEM-FR-004 — camera của bộ giả lập, chép từ kho lúc đăng ký
  simulated?: boolean
}

export type RelayName = keyof RelayStates

// Một lần can thiệp tay một relay (ENV-FR-019) — khớp RelayOverrideLog trong api-spec; ended_at null là đang override
export interface RelayOverrideLog {
  _id: string
  node_id: string
  zone_id: string
  farm_id: string
  relay: RelayName
  // Trạng thái được ép: true = bật, false = tắt
  state: boolean
  started_by?: { _id: string; full_name: string }
  started_by_role?: Role
  started_at: string
  expires_at: string
  ended_at: string | null
  end_reason: 'EXPIRED' | 'CLEARED_EARLY' | 'REPLACED' | null
  // ENV-FR-019 — bật bơm lúc Zone có cảnh báo cảm biến/phun sương và Farm Owner đã xác nhận
  alert_confirmed?: boolean
}

// Token xem live stream 60 giây của một camera (VISION-FR-013) — khớp GET /devices/camera-nodes/{id}/stream-token
export interface StreamToken {
  // Tên stream trên MediaMTX: cam-<device_id>
  path: string
  token: string
  expires_in: number
}
