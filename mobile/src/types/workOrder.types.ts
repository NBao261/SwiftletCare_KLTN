import type { AlertType, OnsiteObservation, PersonRef, SiteCause } from '@/types/alert.types'

// Vòng đời Work Order (Report 3 §6.19, SM-19) — khớp WorkOrderStatus trong api-spec
// WAITING_PARTS: thiết bị hỏng chưa thay tại chỗ, chờ Quản trị viên cấp máy thay (OPS-FR-011)
export type WorkOrderStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'WAITING_PARTS'
  | 'VERIFYING'
  | 'AWAITING_APPROVAL'
  | 'CLOSED'
  | 'CANCELLED'

// Loại phiếu: sửa chữa, bảo trì phòng ngừa (OPS-FR-006), lắp một máy của kế hoạch lắp đặt (FARM-FR-019)
export type WorkOrderKind = 'REPAIR' | 'PREVENTIVE' | 'INSTALLATION'

// Kết cục một lần tới nhà của phiếu sửa chữa (OPS-FR-010) — khớp VisitOutcome trong api-spec
export type VisitOutcome = 'FIXED' | 'FALSE_ALERT' | 'DEVICE_DAMAGED' | 'NOT_RESOLVED'

// Nguồn mở Work Order (BR-39): cảnh báo thiết bị, thiết bị mất kết nối quá 30 phút, chuyên gia cần tới nhà, thợ thấy cảm biến
// hỏng khi kiểm tra tại chỗ, Farm Owner mở tay; G-22: kế hoạch bảo trì đến hạn (PLAN), mục checklist ghi hỏng (CHECKLIST);
// G-24: Farm Owner chấp nhận khuyến nghị (RECOMMENDATION); G-37: nhận một máy của kế hoạch lắp đặt (INSTALLATION)
export type WorkOrderOrigin =
  | 'ALERT'
  | 'OUTAGE'
  | 'EXPERT'
  | 'ONSITE_CHECK'
  | 'MANUAL'
  | 'PLAN'
  | 'CHECKLIST'
  | 'RECOMMENDATION'
  | 'INSTALLATION'

// Kết quả một mục checklist của Work Order phòng ngừa (OPS-FR-007)
export type ChecklistResult = 'OK' | 'DEFECT'

// Một mục checklist — khớp ChecklistItem trong api-spec; result null hoặc thiếu = chưa làm
export interface ChecklistItem {
  item: string
  result?: ChecklistResult | null
  note?: string | null
  // URL tạm (1 giờ)
  photo_url?: string | null
  by?: string | null
  // Tên người ghi mục; null khi chưa ghi
  by_name?: string | null
  at?: string | null
  // Work Order sửa chữa mở từ mục DEFECT
  repair_work_order_id?: string | null
}

export interface WorkOrderHistoryEntry {
  from: WorkOrderStatus | null
  to: WorkOrderStatus
  // null = hệ thống
  by: string | null
  note?: string | null
  at: string
}

// Work Order sửa chữa (OPS-FR-001…004) — các trường mobile dùng, khớp schema WorkOrder trong api-spec
export interface WorkOrder {
  _id: string
  farm_id: string
  house_id: string
  zone_id?: string | null
  node_id?: string | null
  alert_id?: string | null
  alert_type?: AlertType | null
  kind: WorkOrderKind
  origin: WorkOrderOrigin
  // Phiếu lắp đặt: kế hoạch và dòng thiết bị của nó (FARM-FR-019); đang VERIFYING thì các điều kiện vận hành còn thiếu (FARM-FR-020)
  installation_plan_id?: string | null
  installation_line_id?: string | null
  commission_check?: { checked_at: string; missing: string[] } | null
  // Work Order phòng ngừa: kế hoạch bảo trì và checklist chép từ mẫu của kế hoạch (G-22)
  plan_id?: string | null
  checklist?: ChecklistItem[]
  title: string
  description?: string | null
  status: WorkOrderStatus
  // null = nhà không có thợ, Farm Owner xử lý
  assignee?: PersonRef | null
  // null = hệ thống mở
  opened_by?: PersonRef | null
  cause?: SiteCause | null
  work_note?: string | null
  // URL tạm (1 giờ); danh sách không kèm
  photo_urls?: string[]
  // DONE: Work Order phòng ngừa đã duyệt — một lần ghi bảo trì (OPS-FR-008)
  result?: 'REPAIRED' | 'SELF_RECOVERED' | 'DONE' | 'FALSE_ALERT' | null
  // Kết cục lần báo gần nhất của phiếu sửa chữa (OPS-FR-010)
  outcome?: VisitOutcome | null
  // FALSE_ALERT: số đo tại chỗ và giá trị đề xuất, mục đề xuất chờ chuyên gia (farm chưa có chuyên gia thì chờ tới khi có, Report 3 4.10.0)
  false_alert?: { measured_value: number; proposed: Record<string, number>; review_id?: string } | null
  // DEVICE_DAMAGED: bộ phận hỏng, đã thay tại chỗ hay chưa
  damage?: { part: string; replaced_on_site: boolean } | null
  // Yêu cầu máy thay từ kho (OPS-FR-011): device_id là mã trên nhãn của máy được cấp, trống khi chưa cấp
  replacement?: {
    kind: 'SENSOR' | 'CAMERA'
    device_id?: string | null
    requested_at: string
    allocated_at?: string | null
    received_at?: string | null
  } | null
  // NOT_RESOLVED: những gì đã thử
  tried_note?: string | null
  cancel_reason?: string | null
  opened_at: string
  started_at?: string | null
  done_at?: string | null
  verified_at?: string | null
  closed_at?: string | null
  escalated_at?: string | null
  // Thiết bị của phiếu đã bị gỡ, thay hay dời Zone khi phiếu còn mở: hệ thống không kiểm phục hồi bằng dữ liệu nữa
  device_left?: { kind: 'REMOVED' | 'REPLACED' | 'MOVED'; at: string } | null
  history?: WorkOrderHistoryEntry[]
}

// Ảnh trên máy để gửi kèm (multipart): file tạm của camera, hoặc ảnh chọn từ thư viện kèm kiểu ảnh thư viện báo
export interface LocalPhoto {
  uri: string
  type?: string
}

// Thân POST /work-orders/{id}/done
// outcome: kết cục của phiếu sửa chữa (OPS-FR-010; không gửi = FIXED); các trường sau chỉ gửi với kết cục của nó
export interface CompleteWorkOrderInput {
  outcome?: VisitOutcome
  cause?: SiteCause
  workNote?: string
  photos: LocalPhoto[]
  // FALSE_ALERT: số đo tại chỗ và giá trị đề xuất theo khoá của nhóm tham số
  measuredValue?: number
  proposed?: Record<string, number>
  // DEVICE_DAMAGED: bộ phận hỏng, đã thay tại chỗ chưa
  part?: string
  replacedOnSite?: boolean
  // NOT_RESOLVED: những gì đã thử
  triedNote?: string
}

// Thân PUT /work-orders/{id}/checklist
export interface ChecklistItemInput {
  itemIndex: number
  result: ChecklistResult
  note?: string
  photo?: LocalPhoto
}

// Thân POST /alerts/{id}/onsite-check
export interface OnsiteCheckAnswerInput {
  observation: OnsiteObservation
  note?: string
  photo?: LocalPhoto
}

// Số liệu xử lý sự cố của một phạm vi (GET /work-orders/metrics, OPS-FR-009, BR-40): phút làm tròn 1 chữ số, null khi không có mẫu
export interface OpsMetricRow {
  alerts: number
  mtta_min: number | null
  mttr_min: number | null
  // % cảnh báo được xác nhận trong mục tiêu nội bộ target_ack_min
  acknowledged_within_target_pct: number | null
}

// MTTA, MTTR trong [from, to) của farm hoặc một nhà, chia theo nhà và theo thợ; tỷ lệ bảo trì đúng hạn là % (0–100)
export interface OpsMetrics {
  from: string
  to: string
  // Mục tiêu nội bộ để xác nhận, bằng escalation_min (15 phút)
  target_ack_min: number
  overall: OpsMetricRow
  by_house: (OpsMetricRow & { house_id: string; name: string })[]
  by_technician: (OpsMetricRow & { technician_id: string; full_name: string })[]
  // % phiếu bảo trì phòng ngừa đóng đúng hạn; null khi chưa có phiếu nào để tính
  on_time_maintenance_rate: number | null
}
