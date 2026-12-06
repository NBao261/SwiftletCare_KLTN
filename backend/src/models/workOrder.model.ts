import { Schema, model, Document, Types } from 'mongoose'
import type { AlertType } from '@/types'
import type { ProvisionedDeviceKind } from '@/models/provisionedDevice.model'

export const WORK_ORDER_STATUSES = ['OPEN', 'IN_PROGRESS', 'WAITING_PARTS', 'VERIFYING', 'AWAITING_APPROVAL', 'CLOSED', 'CANCELLED'] as const
export type WorkOrderStatus = typeof WORK_ORDER_STATUSES[number]
// mỗi cảnh báo chỉ 1 Work Order ở các trạng thái này
export const OPEN_WORK_ORDER_STATUSES: WorkOrderStatus[] = ['OPEN', 'IN_PROGRESS', 'WAITING_PARTS', 'VERIFYING', 'AWAITING_APPROVAL']

// Kết cục một lần tới nhà của phiếu sửa chữa
export const VISIT_OUTCOMES = ['FIXED', 'FALSE_ALERT', 'DEVICE_DAMAGED', 'NOT_RESOLVED'] as const
export type VisitOutcome = typeof VISIT_OUTCOMES[number]
export const WORK_ORDER_RESULTS = ['REPAIRED', 'SELF_RECOVERED', 'DONE', 'FALSE_ALERT'] as const
export type WorkOrderResult = typeof WORK_ORDER_RESULTS[number]

export const SITE_CAUSES = ['WATER', 'NOZZLE', 'PUMP', 'FAN', 'DOOR', 'SENSOR', 'SPEAKER', 'OTHER'] as const
export type SiteCause = typeof SITE_CAUSES[number]

export const WORK_ORDER_ORIGINS = ['ALERT', 'OUTAGE', 'EXPERT', 'ONSITE_CHECK', 'MANUAL', 'PLAN', 'CHECKLIST', 'RECOMMENDATION', 'INSTALLATION'] as const
export type WorkOrderOrigin = typeof WORK_ORDER_ORIGINS[number]

export const WORK_ORDER_KINDS = ['REPAIR', 'PREVENTIVE', 'INSTALLATION'] as const
export type WorkOrderKind = typeof WORK_ORDER_KINDS[number]

export interface ChecklistItem {
  item: string
  result?: 'OK' | 'DEFECT'
  note?: string
  photo?: string
  by?: Types.ObjectId
  at?: Date
  repair_work_order_id?: Types.ObjectId
}

// Thiết bị của phiếu bị gỡ, thay hay dời: cảnh báo đóng theo nó không phải dữ liệu phục hồi
export const DEVICE_LEFT_KINDS = ['REMOVED', 'REPLACED', 'MOVED'] as const
export type DeviceLeftKind = typeof DEVICE_LEFT_KINDS[number]

export interface WorkOrderHistoryEntry {
  from?: WorkOrderStatus
  to: WorkOrderStatus
  by?: Types.ObjectId
  note?: string
  at: Date
}

export interface IWorkOrder extends Document {
  _id: Types.ObjectId
  farm_id: Types.ObjectId
  house_id: Types.ObjectId
  zone_id?: Types.ObjectId
  node_id?: Types.ObjectId
  alert_id?: Types.ObjectId
  alert_type?: AlertType
  kind: WorkOrderKind
  plan_id?: Types.ObjectId
  installation_plan_id?: Types.ObjectId
  installation_line_id?: Types.ObjectId
  // Lần kiểm vận hành gần nhất của phiếu lắp đặt: các điều kiện còn thiếu, để màn hình ghi rõ
  commission_check?: { checked_at: Date; missing: string[] }
  recommendation_id?: Types.ObjectId
  checklist: ChecklistItem[]
  origin: WorkOrderOrigin
  title: string
  description?: string
  status: WorkOrderStatus
  // Index unique một phần dùng cờ này vì partialFilterExpression trước MongoDB 6.0 không nhận $in
  is_open: boolean
  // Không có = nhà không có thợ, Farm Owner xử lý
  assignee_id?: Types.ObjectId
  opened_by?: Types.ObjectId
  cause?: SiteCause
  work_note?: string
  photos: string[]
  result?: WorkOrderResult
  outcome?: VisitOutcome
  // Số đo tại chỗ và giá trị đề xuất; chỉ áp khi người quyết định chấp nhận mục đề xuất
  false_alert?: { measured_value: number; proposed: Record<string, number>; review_id?: Types.ObjectId }
  damage?: { part: string; replaced_on_site: boolean }
  // Có mặt khi chờ máy thay từ kho; cấp rồi mới nhận được
  replacement?: {
    kind: ProvisionedDeviceKind
    provisioned_device_id?: Types.ObjectId
    requested_at: Date
    allocated_at?: Date
    allocated_by?: Types.ObjectId
    received_at?: Date
  }
  tried_note?: string
  cancel_reason?: string
  opened_at: Date
  started_at?: Date
  done_at?: Date
  verified_at?: Date
  closed_at?: Date
  assigned_at?: Date
  escalated_at?: Date
  device_left?: { kind: DeviceLeftKind; at: Date }
  history: WorkOrderHistoryEntry[]
}

const workOrderSchema = new Schema<IWorkOrder>(
  {
    farm_id:     { type: Schema.Types.ObjectId, ref: 'Farm', required: true },
    house_id:    { type: Schema.Types.ObjectId, ref: 'House', required: true },
    zone_id:     { type: Schema.Types.ObjectId, ref: 'Zone' },
    node_id:     { type: Schema.Types.ObjectId },
    alert_id:    { type: Schema.Types.ObjectId, ref: 'Alert' },
    alert_type:  { type: String },
    kind:        { type: String, enum: WORK_ORDER_KINDS, default: 'REPAIR' },
    plan_id:     { type: Schema.Types.ObjectId, ref: 'MaintenancePlan' },
    installation_plan_id: { type: Schema.Types.ObjectId, ref: 'InstallationPlan' },
    installation_line_id: { type: Schema.Types.ObjectId },
    commission_check: {
      type: { checked_at: { type: Date, required: true }, missing: { type: [String], default: [] }, _id: false },
    },
    recommendation_id: { type: Schema.Types.ObjectId, ref: 'Recommendation' },
    checklist: [{
      item:   { type: String, required: true },
      result: { type: String, enum: ['OK', 'DEFECT'] },
      note:   { type: String },
      photo:  { type: String },
      by:     { type: Schema.Types.ObjectId, ref: 'User' },
      at:     { type: Date },
      repair_work_order_id: { type: Schema.Types.ObjectId, ref: 'WorkOrder' },
      _id: false,
    }],
    origin:      { type: String, enum: WORK_ORDER_ORIGINS, required: true },
    title:       { type: String, required: true },
    description: { type: String },
    status:      { type: String, enum: WORK_ORDER_STATUSES, default: 'OPEN' },
    is_open:     { type: Boolean, default: true },
    assignee_id: { type: Schema.Types.ObjectId, ref: 'User' },
    opened_by:   { type: Schema.Types.ObjectId, ref: 'User' },
    cause:       { type: String, enum: SITE_CAUSES },
    work_note:   { type: String },
    photos:      { type: [String], default: [] },
    result:      { type: String, enum: WORK_ORDER_RESULTS },
    outcome:     { type: String, enum: VISIT_OUTCOMES },
    false_alert: {
      type: {
        measured_value: { type: Number, required: true },
        proposed:       { type: Schema.Types.Mixed, required: true },
        review_id:      { type: Schema.Types.ObjectId, ref: 'ParameterReview' },
        _id: false,
      },
    },
    damage: {
      type: {
        part:             { type: String, required: true },
        replaced_on_site: { type: Boolean, required: true },
        _id: false,
      },
    },
    replacement: {
      type: {
        kind:                  { type: String, enum: ['SENSOR', 'CAMERA'] satisfies ProvisionedDeviceKind[], required: true },
        provisioned_device_id: { type: Schema.Types.ObjectId, ref: 'ProvisionedDevice' },
        requested_at:          { type: Date, required: true },
        allocated_at:          { type: Date },
        allocated_by:          { type: Schema.Types.ObjectId, ref: 'User' },
        received_at:           { type: Date },
        _id: false,
      },
    },
    tried_note:  { type: String },
    cancel_reason: { type: String },
    opened_at:   { type: Date, default: Date.now },
    started_at:  { type: Date },
    done_at:     { type: Date },
    verified_at: { type: Date },
    closed_at:   { type: Date },
    assigned_at: { type: Date },
    escalated_at: { type: Date },
    device_left: {
      type: {
        kind: { type: String, enum: DEVICE_LEFT_KINDS, required: true },
        at:   { type: Date, required: true },
        _id: false,
      },
    },
    history: [{
      from: { type: String, enum: WORK_ORDER_STATUSES },
      to:   { type: String, enum: WORK_ORDER_STATUSES, required: true },
      by:   { type: Schema.Types.ObjectId, ref: 'User' },
      note: { type: String },
      at:   { type: Date, required: true },
      _id: false,
    }],
  },
  { versionKey: false },
)

workOrderSchema.index({ house_id: 1, status: 1 })
workOrderSchema.index({ assignee_id: 1, status: 1 })
workOrderSchema.index({ status: 1, 'replacement.requested_at': 1 }, { partialFilterExpression: { status: 'WAITING_PARTS' } })
// Một máy trong kho chỉ được cấp cho một phiếu đang mở
workOrderSchema.index(
  { 'replacement.provisioned_device_id': 1 },
  { unique: true, partialFilterExpression: { is_open: true, 'replacement.provisioned_device_id': { $exists: true } } },
)
workOrderSchema.index({ plan_id: 1, status: 1 }, { partialFilterExpression: { plan_id: { $exists: true } } })
// lần mở đồng thời thứ hai gặp lỗi trùng khoá
workOrderSchema.index(
  { alert_id: 1 },
  { unique: true, partialFilterExpression: { is_open: true, alert_id: { $exists: true } } },
)

export const WorkOrder = model<IWorkOrder>('WorkOrder', workOrderSchema)
