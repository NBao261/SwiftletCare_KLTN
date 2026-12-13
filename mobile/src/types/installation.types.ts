import type { LocalPhoto, WorkOrderStatus } from './workOrder.types'

// Kế hoạch lắp đặt một nhà (FARM-FR-016…021, Report 3 §6.25) — khớp InstallationPlanStatus trong api-spec. Mỗi nhà chỉ một kế
// hoạch ở DRAFT…INSTALLING
export type InstallationPlanStatus = 'DRAFT' | 'SUBMITTED' | 'ALLOCATED' | 'INSTALLING' | 'COMMISSIONED' | 'CANCELLED'

// Trạng thái một dòng thiết bị, backend suy ra (Report 3 §6.26)
export type InstallationLineState = 'PLANNED' | 'ALLOCATED' | 'RECEIVED' | 'REPLACEMENT_REQUESTED' | 'INSTALLED' | 'COMMISSIONED'

// Vấn đề khi nhận máy: không có trong hàng nhận, hỏng khi nhận
export type InstallationProblem = 'MISSING' | 'DEFECTIVE'

export type InstallationDeviceKind = 'SENSOR' | 'CAMERA'

// Một dòng thiết bị của kế hoạch: máy đã cấp, phiếu lắp đặt, thiết bị đã đăng ký, lần báo thiếu hay hỏng gần nhất
export interface InstallationPlanLine {
  index: number
  _id: string
  kind: InstallationDeviceKind
  state: InstallationLineState
  // Bộ điều khiển: Zone dự kiến, đổi theo Zone đã đăng ký
  zone_id?: string | null
  zone_name?: string | null
  // Mã trên nhãn của máy đang cấp
  device_id?: string | null
  received_at?: string | null
  work_order?: { _id: string; status: WorkOrderStatus; photos: number; missing: string[] } | null
  // decommissioned_at: thiết bị của dòng đã bị gỡ khỏi nhà sau khi lắp
  node?: {
    _id: string
    device_id: string
    status: 'PENDING' | 'ONLINE' | 'OFFLINE'
    first_seen?: string | null
    decommissioned_at?: string | null
  } | null
  problem?: {
    kind: InstallationProblem
    note?: string | null
    at: string
    photo_url?: string | null
    device_id?: string | null
  } | null
  replacement_requested_at?: string | null
  commissioned_at?: string | null
}

// Chỉ số (từ 0) các mục checklist mặc định bị bỏ, theo loại thiết bị; mảng rỗng là giữ đủ
export interface SkipChecklist {
  SENSOR: number[]
  CAMERA: number[]
}

export interface InstallationPlan {
  _id: string
  farm_id: string
  house_id: string
  house_name?: string | null
  status: InstallationPlanStatus
  note?: string | null
  // Lý do Quản trị viên trả lại lần gần nhất
  return_reason?: string | null
  cancel_reason?: string | null
  extra_checklist: string[]
  // Mục checklist mặc định chủ trại bỏ chọn (chọn trên web); kế hoạch cũ có thể không có
  skip_checklist?: SkipChecklist
  created_at: string
  submitted_at?: string | null
  allocated_at?: string | null
  commissioned_at?: string | null
  devices: InstallationPlanLine[]
}

// Thân POST /installation-plans (kèm house_id) và PUT /installation-plans/{id}
export interface InstallationPlanInput {
  zones: { zone_id: string; controllers: number }[]
  cameras: number
  note?: string
  extra_checklist: string[]
  // Gửi lại đúng danh sách đang có: backend ghi đè cả trường khi sửa
  skip_checklist: SkipChecklist
}

// Thân POST /installation-plans/{id}/report (multipart): máy hỏng cần một ảnh
export interface InstallationReportInput {
  index: number
  problem: InstallationProblem
  note?: string
  photo?: LocalPhoto
}
