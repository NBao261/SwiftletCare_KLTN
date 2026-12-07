// Module OPS: Work Order sửa chữa, phòng ngừa và MTTA/MTTR; api-spec WorkOrder, ChecklistItem, OpsMetrics
import type { AlertType } from '@/types/alert.types';

export type WorkOrderStatus =
  'OPEN' | 'IN_PROGRESS' | 'WAITING_PARTS' | 'VERIFYING' | 'AWAITING_APPROVAL' | 'CLOSED' | 'CANCELLED';

// Loại phiếu: sửa chữa, bảo trì phòng ngừa, hoặc lắp một máy của kế hoạch lắp đặt
export type WorkOrderKind = 'REPAIR' | 'PREVENTIVE' | 'INSTALLATION';

// Kết cục một lần tới nhà của phiếu sửa chữa
export type VisitOutcome = 'FIXED' | 'FALSE_ALERT' | 'DEVICE_DAMAGED' | 'NOT_RESOLVED';

// Nguồn mở Work Order
export type WorkOrderOrigin = 'ALERT' | 'OUTAGE' | 'EXPERT' | 'ONSITE_CHECK' | 'MANUAL' | 'PLAN' | 'CHECKLIST' | 'RECOMMENDATION' | 'INSTALLATION';

// nguyên nhân thợ tìm thấy tại chỗ
export type SiteCause = 'WATER' | 'NOZZLE' | 'PUMP' | 'FAN' | 'DOOR' | 'SENSOR' | 'SPEAKER' | 'OTHER';

// Kết quả khi đóng: sửa chữa (REPAIRED, SELF_RECOVERED, FALSE_ALERT) hoặc phòng ngừa đã duyệt (DONE: một lần ghi bảo trì)
export type WorkOrderResult = 'REPAIRED' | 'SELF_RECOVERED' | 'DONE' | 'FALSE_ALERT';

// kết quả 1 mục checklist; null = chưa làm
export type ChecklistResult = 'OK' | 'DEFECT';

// Một mục checklist của Work Order phòng ngừa hoặc lắp đặt (api-spec ChecklistItem)
export interface WorkOrderChecklistItem {
  item: string;
  result: ChecklistResult | null;
  note: string | null;
  // URL tạm 1 giờ, chỉ có ở GET /work-orders/{id}
  photo_url: string | null;
  by: string | null;
  // Tên người ghi đi kèm phiếu: Kỹ thuật viên không đọc được danh sách thành viên
  by_name?: string | null;
  at: string | null;
  // Work Order sửa chữa mở từ mục ghi DEFECT
  repair_work_order_id: string | null;
}

export interface WorkOrderPerson {
  _id: string;
  full_name: string;
}

// Một lần đổi trạng thái; by null = hệ thống
export interface WorkOrderHistoryEntry {
  from: WorkOrderStatus | null;
  to: WorkOrderStatus;
  by: string | null;
  by_name?: string | null;
  note: string | null;
  at: string;
}

// Thiết bị của phiếu đã bị gỡ, thay hay dời Zone khi phiếu còn mở: hệ thống không kiểm phục hồi bằng dữ liệu nữa
export type WorkOrderDeviceLeftKind = 'REMOVED' | 'REPLACED' | 'MOVED';

// Báo động giả: số đo tại chỗ và giá trị đề xuất theo khoá của nhóm tham số
export interface WorkOrderFalseAlert {
  measured_value: number;
  proposed: Record<string, number>;
  // Mục đề xuất ở hàng đợi chuyên gia
  review_id?: string;
}

// Yêu cầu máy thay từ kho của phiếu chờ thiết bị
export interface WorkOrderReplacement {
  kind: 'SENSOR' | 'CAMERA';
  provisioned_device_id: string | null;
  // Mã trên nhãn của máy được cấp; trống khi chưa cấp
  device_id?: string | null;
  requested_at: string;
  allocated_at: string | null;
  allocated_by: string | null;
  received_at: string | null;
}

export interface WorkOrder {
  _id: string;
  farm_id: string;
  house_id: string;
  zone_id: string | null;
  node_id: string | null;
  alert_id: string | null;
  alert_type: AlertType | null;
  kind: WorkOrderKind;
  origin: WorkOrderOrigin;
  // Kế hoạch bảo trì của Work Order phòng ngừa
  plan_id?: string | null;
  // Khuyến nghị đã mở Work Order này (nguồn RECOMMENDATION)
  recommendation_id?: string | null;
  // Phòng ngừa: checklist chép từ mẫu của kế hoạch; lắp đặt: checklist mặc định của loại máy cộng mục thêm; sửa chữa thì rỗng
  checklist?: WorkOrderChecklistItem[];
  // Phiếu lắp đặt: kế hoạch và dòng máy của nó
  installation_plan_id?: string | null;
  installation_line_id?: string | null;
  // Phiếu lắp đặt đang kiểm tra: lần kiểm vận hành gần nhất, missing là chữ backend viết sẵn cho người đọc
  commission_check?: { checked_at: string; missing: string[] } | null;
  title: string;
  description: string | null;
  status: WorkOrderStatus;
  // null = nhà không có thợ, Farm Owner tự xử lý
  assignee: WorkOrderPerson | null;
  // null = hệ thống mở
  opened_by: WorkOrderPerson | null;
  cause: SiteCause | null;
  work_note: string | null;
  // Chỉ có ở GET /work-orders/{id}, URL tạm 1 giờ
  photo_urls?: string[];
  result: WorkOrderResult | null;
  // Kết cục lần báo gần nhất của phiếu sửa chữa; phiếu cũ không có
  outcome?: VisitOutcome | null;
  false_alert?: WorkOrderFalseAlert | null;
  damage?: { part: string; replaced_on_site: boolean } | null;
  replacement?: WorkOrderReplacement | null;
  // Chưa xử lý được: những gì đã thử
  tried_note?: string | null;
  cancel_reason: string | null;
  opened_at: string;
  started_at: string | null;
  done_at: string | null;
  verified_at: string | null;
  // Lúc giao cho thợ hiện tại; quá hạn "chưa ai bắt đầu" tính từ đây
  assigned_at: string | null;
  closed_at: string | null;
  escalated_at: string | null;
  // Không có ở phiếu cũ
  device_left?: { kind: WorkOrderDeviceLeftKind; at: string } | null;
  history: WorkOrderHistoryEntry[];
}

// Phút, null khi không có mẫu
export interface OpsMetricRow {
  alerts: number;
  mtta_min: number | null;
  mttr_min: number | null;
  acknowledged_within_target_pct: number | null;
}

export interface OpsMetrics {
  from: string;
  to: string;
  target_ack_min: number;
  overall: OpsMetricRow;
  by_house: Array<OpsMetricRow & { house_id: string; name: string }>;
  by_technician: Array<OpsMetricRow & { technician_id: string; full_name: string }>;
  on_time_maintenance_rate: number | null;
}
