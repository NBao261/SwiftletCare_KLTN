import { Schema, model, Document, Types } from 'mongoose'
import type { ProvisionedDeviceKind } from '@/models/provisionedDevice.model'

export const INSTALLATION_PLAN_STATUSES = ['DRAFT', 'SUBMITTED', 'ALLOCATED', 'INSTALLING', 'COMMISSIONED', 'CANCELLED'] as const
export type InstallationPlanStatus = typeof INSTALLATION_PLAN_STATUSES[number]
// Mỗi nhà chỉ một kế hoạch ở các trạng thái này; máy đã cấp được giữ cho nhà đó
export const OPEN_PLAN_STATUSES: InstallationPlanStatus[] = ['DRAFT', 'SUBMITTED', 'ALLOCATED', 'INSTALLING']
export const PLAN_PROBLEMS = ['MISSING', 'DEFECTIVE'] as const
export type PlanProblem = typeof PLAN_PROBLEMS[number]

// Trạng thái của từng máy suy ra từ các mốc này, không lưu riêng
export interface IPlannedDevice {
  _id: Types.ObjectId
  kind: ProvisionedDeviceKind
  zone_id?: Types.ObjectId
  provisioned_device_id?: Types.ObjectId
  work_order_id?: Types.ObjectId
  node_id?: Types.ObjectId
  received_at?: Date
  replacement_requested_at?: Date
  // Lần báo thiếu hoặc hỏng gần nhất; máy hỏng giữ lại để Quản trị viên thu hồi khi nhận về
  problem?: { kind: PlanProblem; note?: string; photo?: string; provisioned_device_id?: Types.ObjectId; at: Date }
  commissioned_at?: Date
}

export interface IInstallationPlan extends Document {
  _id: Types.ObjectId
  farm_id: Types.ObjectId
  house_id: Types.ObjectId
  created_by: Types.ObjectId
  status: InstallationPlanStatus
  note?: string
  return_reason?: string
  cancel_reason?: string
  extra_checklist: string[]
  // Chỉ số các mục mặc định Chủ nhà yến bỏ chọn, theo loại thiết bị
  skip_checklist?: Partial<Record<ProvisionedDeviceKind, number[]>>
  devices: Types.DocumentArray<IPlannedDevice & Types.Subdocument>
  submitted_at?: Date
  allocated_at?: Date
  commissioned_at?: Date
  cancelled_at?: Date
  created_at: Date
  updated_at: Date
}

const installationPlanSchema = new Schema<IInstallationPlan>(
  {
    farm_id:    { type: Schema.Types.ObjectId, ref: 'Farm', required: true },
    house_id:   { type: Schema.Types.ObjectId, ref: 'House', required: true },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status:     { type: String, enum: INSTALLATION_PLAN_STATUSES, default: 'DRAFT' },
    note:          { type: String },
    return_reason: { type: String },
    cancel_reason: { type: String },
    extra_checklist: { type: [String], default: [] },
    skip_checklist: {
      SENSOR: { type: [Number], default: [] },
      CAMERA: { type: [Number], default: [] },
    },
    devices: [{
      kind:                  { type: String, enum: ['SENSOR', 'CAMERA'] satisfies ProvisionedDeviceKind[], required: true },
      zone_id:               { type: Schema.Types.ObjectId, ref: 'Zone' },
      provisioned_device_id: { type: Schema.Types.ObjectId, ref: 'ProvisionedDevice' },
      work_order_id:         { type: Schema.Types.ObjectId, ref: 'WorkOrder' },
      node_id:               { type: Schema.Types.ObjectId },
      received_at:           { type: Date },
      replacement_requested_at: { type: Date },
      problem: {
        type: {
          kind:  { type: String, enum: PLAN_PROBLEMS, required: true },
          note:  { type: String },
          photo: { type: String },
          provisioned_device_id: { type: Schema.Types.ObjectId, ref: 'ProvisionedDevice' },
          at:    { type: Date, required: true },
          _id: false,
        },
      },
      commissioned_at:       { type: Date },
    }],
    submitted_at:    { type: Date },
    allocated_at:    { type: Date },
    commissioned_at: { type: Date },
    cancelled_at:    { type: Date },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, versionKey: false },
)

// Kế hoạch thứ hai của cùng nhà gặp lỗi trùng khoá
installationPlanSchema.index({ house_id: 1 }, { unique: true, partialFilterExpression: { status: { $in: OPEN_PLAN_STATUSES } } })
installationPlanSchema.index({ 'devices.provisioned_device_id': 1 })
installationPlanSchema.index({ status: 1, submitted_at: 1 })

export const InstallationPlan = model<IInstallationPlan>('InstallationPlan', installationPlanSchema)
