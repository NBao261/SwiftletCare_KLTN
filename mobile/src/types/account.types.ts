import type { Role } from './auth.types'

// Lời mời thành viên farm — khớp schema Invitation của api-spec (AUTH-FR-010, Report 3 §6.4)
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED'
export type InvitedRole = Extract<Role, 'FARM_OWNER' | 'DOMAIN_EXPERT' | 'FARM_TECHNICIAN'>

export interface Invitation {
  _id: string
  farm_id: string
  invited_email: string
  invited_role: InvitedRole
  invited_by: string
  status: InvitationStatus
  expires_at: string
  responded_at?: string
  created_at: string
}

// Một lời mời đang chờ của người đăng nhập (GET /invitations/received); token dùng để chấp nhận / từ chối như link trong thư
export interface ReceivedInvitation {
  _id: string
  token: string
  invited_role: InvitedRole
  expires_at: string
  farm: { _id: string; name: string }
}

// Body của POST /farms/{id}/members
export interface InviteMemberPayload {
  email: string
  role: InvitedRole
  // Chỉ với FARM_TECHNICIAN: nhận lời mời xong là được giao luôn các nhà này (AUTH-FR-013, tối đa 50 nhà của farm)
  house_ids?: string[]
}

// Một quyết định trong lịch sử hoạt động của farm (EXPERT-FR-009, api-spec ExpertActivityEntry, GET /expert-activity).
// action là mã audit của backend (THRESHOLD_UPDATED, ALERT_VERDICT_SET…); Farm Owner làm thay khi farm chưa có chuyên
// gia (BR-22) thì actor_role = FARM_OWNER
export interface ExpertActivityEntry {
  _id: string
  action: string
  actor: { _id: string; full_name?: string } | null
  actor_role: Extract<Role, 'FARM_OWNER' | 'DOMAIN_EXPERT'>
  target_type: string
  target_id: string
  zone_id?: string | null
  house_id?: string | null
  // Giá trị cũ/mới (before, after) hoặc kết quả kiểm chứng (result) — hình dạng tuỳ action
  metadata?: Record<string, unknown>
  created_at: string
}

// Mục duyệt thay đổi của Farm Owner trên farm có chuyên gia (EXPERT-FR-010, api-spec ParameterReview)
export type ChangeReviewStatus = 'PENDING_REVIEW' | 'ACCEPTED' | 'REVERTED' | 'ADJUSTED'
// Trạng thái của mục duyệt: thêm PROPOSED, REJECTED cho đề xuất chưa áp (OPS-FR-010)
export type ParameterReviewStatus = ChangeReviewStatus | 'PROPOSED' | 'REJECTED'
// CHANGE: thay đổi đã áp (mục cũ không có trường này); PROPOSAL: đề xuất từ hiện trường chưa áp
export type ParameterReviewKind = 'CHANGE' | 'PROPOSAL'
// Ai mở đề xuất: chủ trại, kỹ thuật viên (báo động giả lúc tới nhà) hoặc hệ thống (rà soát báo động giả, EXPERT-FR-023)
export type ParameterReviewSource = 'OWNER' | 'TECHNICIAN' | 'FALSE_ALERT_REVIEW'
// Một cảnh báo đã đếm của rà soát báo động giả; false_by trống là cảnh báo không giả
export interface ParameterReviewEvidence {
  alert_id: string
  at: string
  title: string
  false_by?: 'REJECTED' | 'NOTHING_UNUSUAL' | 'FALSE_ALERT' | null
  reading?: Record<string, unknown> | null
}

// Nhóm tham số của mục duyệt (BR-22, Report 3 4.2.15): theo Zone (thresholds, fuzzy, detection), theo nhà (return_rate_drop,
// health_levels, counting_schedule), theo camera (counting_ring) — khớp PARAMETER_GROUPS của backend
export type ParameterReviewGroup =
  | 'thresholds'
  | 'fuzzy'
  | 'detection'
  | 'return_rate_drop'
  | 'health_levels'
  | 'counting_schedule'
  | 'counting_ring'

export interface ParameterReview {
  _id: string
  // Zone, nhà hoặc camera của thay đổi
  target_id?: string
  // Chỉ có ở nhóm theo Zone
  zone_id?: string
  // Nhà của đối tượng (mục cũ trước Report 3 4.2.15 có thể thiếu, khi đó tìm nhà qua Zone)
  house_id?: string
  // Chỉ có ở nhóm counting_ring
  camera_node_id?: string
  farm_id: string
  group: ParameterReviewGroup
  old_values: Record<string, unknown>
  new_values: Record<string, unknown>
  status: ParameterReviewStatus
  kind?: ParameterReviewKind
  source?: ParameterReviewSource | null
  // Phiếu công việc mà đề xuất đến từ đó (báo động giả lúc tới nhà)
  work_order_id?: string | null
  alert_id?: string | null
  evidence?: ParameterReviewEvidence[] | null
  // Lý do bác đề xuất
  note?: string | null
  // Trống khi hệ thống mở đề xuất
  changed_by?: string | null
  reviewed_by?: string | null
  reviewed_at?: string | null
  created_at: string
  updated_at: string
}

// Gợi ý hệ số Farm Owner gửi chuyên gia (EXPERT-FR-011, api-spec CoefficientProposal)
export type ProposalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED'

export type CoefficientProposalSource = 'OWNER' | 'SWITCHING_REVIEW'

export interface CoefficientProposal {
  _id: string
  zone_id: string
  farm_id: string
  // Trống khi rà soát đóng cắt mở đề xuất
  submitted_by: string | { _id: string; full_name?: string } | null
  // Bản ghi cũ không có là OWNER; SWITCHING_REVIEW: rà soát đóng cắt mở (ANALYTICS-FR-019)
  source?: CoefficientProposalSource | null
  // SWITCHING_REVIEW: ngày được rà soát, YYYY-MM-DD giờ Việt Nam
  review_date?: string | null
  suggested_values: Record<string, number | unknown>
  current_values: Record<string, number | unknown>
  predicted?: {
    in_range_now?: number
    in_range_suggested?: number
    misting_now?: number
    misting_suggested?: number
    in_range_pct?: number
    // Số lần bật tắt mỗi ngày và chu kỳ ngắn dự kiến, hiện tại / gợi ý (BR-48)
    switches_misting_now?: number
    switches_misting_suggested?: number
    switches_ventilation_now?: number
    switches_ventilation_suggested?: number
    short_cycles_now?: number
    short_cycles_suggested?: number
  } | null
  r_squared?: number
  predicted_in_range_pct?: number
  status: ProposalStatus
  // Lý do từ chối
  note?: string | null
  decided_by?: string | null
  decided_at?: string | null
  created_at: string
}

// Việc Farm Owner nhắc chuyên gia được (POST /expert-activity/reminders, BR-22 nhóm C): kết luận cảnh báo suy luận, báo cáo sức
// khoẻ, mùa vụ đã đóng
export type ExpertReminderKind = 'alert' | 'health_report' | 'harvest_cycle'

export interface ExpertReminder {
  kind: ExpertReminderKind
  id: string
  expert_reminded_at: string
}
