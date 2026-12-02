import type { DetectionTuning, FuzzyTuning, HouseStage, Thresholds } from '@/types/farm.types'

// Hồ sơ cấu hình của farm (EXPERT-FR-014, 015; Report 3 §6.23) — khớp ConfigProfile, ConfigProfileInput trong api-spec

export type ConfigProfileStatus = 'DRAFT' | 'APPROVED' | 'ARCHIVED'

// Khung phát loa theo giờ tròn 'HH:00' (end tối đa '24:00', sau start)
export interface SpeakerWindow {
  start: string
  end: string
}

export interface SpeakerSchedule {
  enabled: boolean
  // 1–2 khung
  windows: SpeakerWindow[]
}

// Nội dung hồ sơ: mỗi nhóm có thể bỏ trống (áp hồ sơ thì nhóm đó không đổi), có mặt thì đủ mọi khoá; cần ít nhất một nhóm
export interface ConfigProfileInput {
  name: string
  stage?: HouseStage | null
  thresholds?: Thresholds
  fuzzy_tuning?: FuzzyTuning
  detection_tuning?: DetectionTuning
  speaker_schedule?: SpeakerSchedule
}

export interface ConfigProfileApplication {
  house_ids: string[]
  zone_count: number
  applied_by: string
  applied_at: string
}

export interface ConfigProfile extends ConfigProfileInput {
  _id: string
  farm_id: string
  author_id: string
  status: ConfigProfileStatus
  approved_by?: string
  approved_at?: string
  archived_at?: string
  applications?: ConfigProfileApplication[]
  created_at: string
  updated_at: string
}

// POST /profiles/{id}/apply: phiên bản cấu hình mới của từng zone đã nhận hồ sơ
export interface ConfigProfileApplyResult {
  profile_id: string
  zones: { zone_id: string; house_id: string; name: string; config_version: number }[]
}
