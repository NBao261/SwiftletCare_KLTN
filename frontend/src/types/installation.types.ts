// Module INSTALLATION: kế hoạch lắp đặt một nhà (FARM-FR-016…021); chỉ cấu trúc, thiết bị và tiến độ, không số đo
import type { DeviceStatus, ProvisionedDeviceKind } from '@/types/device.types'
import type { WorkOrderStatus } from '@/types/workOrder.types'

export type InstallationPlanStatus = 'DRAFT' | 'SUBMITTED' | 'ALLOCATED' | 'INSTALLING' | 'COMMISSIONED' | 'CANCELLED'

// Backend suy ra từ tiến độ của dòng, không lưu
export type InstallationLineState = 'PLANNED' | 'ALLOCATED' | 'RECEIVED' | 'REPLACEMENT_REQUESTED' | 'INSTALLED' | 'COMMISSIONED'

// Vấn đề báo khi nhận máy
export type InstallationProblem = 'MISSING' | 'DEFECTIVE'

export interface InstallationPlanLine {
  index: number
  _id: string
  kind: ProvisionedDeviceKind
  state: InstallationLineState
  zone_id: string | null
  zone_name: string | null
  provisioned_device_id: string | null
  device_id: string | null
  received_at: string | null
  // missing: điều còn thiếu ở lần kiểm gần nhất, chữ backend viết sẵn cho người đọc
  work_order: { _id: string; status: WorkOrderStatus; photos: number; missing: string[] } | null
  // decommissioned_at: thiết bị của dòng đã bị gỡ khỏi nhà sau khi lắp
  node: { _id: string; device_id: string; status: DeviceStatus; first_seen: string | null; decommissioned_at: string | null } | null
  problem: { kind: InstallationProblem; note: string | null; at: string; device_id: string | null } | null
  replacement_requested_at: string | null
  commissioned_at: string | null
}

export interface InstallationPlan {
  _id: string
  farm_id: string
  farm_name: string | null
  house_id: string
  house_name: string | null
  status: InstallationPlanStatus
  note: string | null
  return_reason: string | null
  cancel_reason: string | null
  extra_checklist: string[]
  // Chỉ số mục mặc định bỏ chọn, theo loại thiết bị
  skip_checklist?: { SENSOR: number[]; CAMERA: number[] }
  created_at: string
  submitted_at: string | null
  allocated_at: string | null
  commissioned_at: string | null
  devices: InstallationPlanLine[]
}
