import type { AlertSeverity, AlertStatus } from '@/types'

// "Inferred alert": khớp INFERRED_ALERT_TYPES của backend; MISTING_INEFFECTIVE là cảnh báo đo trực tiếp
export type InferredAlertType = 'NOISE_ANOMALY' | 'SENSOR_ANOMALY' | 'FORECAST_BREACH' | 'LOW_RETURN_RATE'
export type AlertVerdictResult = 'CONFIRMED' | 'REJECTED'

export interface ExpertVerdict {
  result: AlertVerdictResult
  note?: string | null
  by?: { _id: string; full_name: string } | string
  role?: 'DOMAIN_EXPERT' | 'FARM_OWNER'
  at: string
}

export interface InferredAlertItem {
  _id: string
  farm_id: string
  zone_id?: string
  // Cảnh báo đếm chim thuộc cả nhà, không có Zone
  house_id?: string
  node_id?: string
  type: InferredAlertType
  severity: AlertSeverity
  status: AlertStatus
  previous_status?: 'ACTIVE' | 'ACKNOWLEDGED'
  title: string
  message: string
  snapshot_url?: string
  metadata?: Record<string, unknown>
  occurrence_count?: number
  created_at: string
  last_seen_at?: string
  acknowledged_at?: string
  acknowledgement_note?: string
  expert_verdict?: ExpertVerdict
  // lần Farm Owner nhắc chuyên gia kết luận
  expert_reminded_at?: string | null
}

// bộ lọc danh sách cảnh báo suy luận (GET /alerts?verdict=…)
export interface InferredAlertQuery {
  farmId?: string
  zoneId?: string
  verdict: 'any' | 'pending' | 'confirmed' | 'rejected'
  type?: InferredAlertType
  severity?: AlertSeverity
  page?: number
  limit?: number
}

export interface ExpertVerdictStats {
  type: InferredAlertType
  confirmed: number
  rejected: number
  pending: number
  confirmedPct: number | null
}

// Bằng chứng của cảnh báo suy luận
export interface TelemetrySample {
  timestamp: string
  temperature?: number | null
  humidity?: number | null
  nh3_ppm?: number | null
  co2_ppm?: number | null
  sound_db?: number | null
}

export interface BirdCountBucket {
  bucket_start: string
  entry_count: number
  exit_count: number
}

export interface ZoneInRange {
  zone_id: string
  name: string
  status: 'ok' | 'missing'
  temp_in_range_pct: number | null
  humidity_in_range_pct: number | null
}

// quan sát tại chỗ của Kỹ thuật viên
export type OnsiteObservation =
  | 'BIRDS_DISTURBED'
  | 'WORK_OR_PEOPLE_NEARBY'
  | 'RAIN'
  | 'SENSOR_DIRTY_OR_FAULTY'
  | 'NOTHING_UNUSUAL'
  | 'OTHER'

export interface OnsiteCheck {
  technician_id?: { _id: string; full_name: string }
  requested_at: string
  observation: OnsiteObservation | null
  note?: string | null
  photo_url?: string | null
  answered_by?: { _id: string; full_name: string } | null
  answered_at?: string | null
}

export interface AlertEvidence {
  alert_id: string
  type: InferredAlertType
  window: { from: string; to: string }
  telemetry?: {
    status: 'ok' | 'missing'
    samples: TelemetrySample[]
  } | null
  bird_counts?: {
    status: 'ok' | 'missing'
    buckets: BirdCountBucket[]
  } | null
  zones_in_range?: ZoneInRange[] | null
  noise_alerts?: InferredAlertItem[] | null
  device_alerts: InferredAlertItem[]
  earlier_verdicts: InferredAlertItem[]
  onsite_checks?: OnsiteCheck[] | null
  // Phiên đếm đã ghi chứa lúc cảnh báo; null khi nhà không có camera hoặc ngoài khung giờ đếm
  recording?: SessionRecordingLink | null
}

export interface SessionRecordingLink {
  farm_id: string
  house_id: string
  camera_node_id: string
  date: string
  session: 'MORNING_EXIT' | 'EVENING_ENTRY'
  at: string
}

// Lịch sử hoạt động chuyên gia trên farm
export interface ExpertActivityEntry {
  _id: string
  action: string
  actor: { _id: string; full_name: string } | null
  actor_role: 'DOMAIN_EXPERT' | 'FARM_OWNER'
  target_type: string
  target_id?: string
  zone_id?: string | null
  house_id?: string | null
  metadata: Record<string, unknown>
  created_at: string
}

export interface ExpertActivityQuery {
  farmId: string
  houseId?: string
  zoneId?: string
  type?: string
  from?: string
  to?: string
  page?: number
  limit?: number
}
