import { Schema, model, Document, Types } from 'mongoose'

export const PARAMETER_GROUPS = [
  'thresholds', 'fuzzy', 'detection', 'return_rate_drop', 'health_levels', 'counting_schedule', 'counting_ring',
] as const
export type ParameterGroup = typeof PARAMETER_GROUPS[number]
export const PARAMETER_REVIEW_STATUSES = ['PENDING_REVIEW', 'ACCEPTED', 'REVERTED', 'ADJUSTED', 'PROPOSED', 'REJECTED'] as const
export type ParameterReviewStatus = typeof PARAMETER_REVIEW_STATUSES[number]
// CHANGE: thay đổi đã áp ngay, chờ chuyên gia duyệt. PROPOSAL: chưa áp gì, người quyết định áp hoặc bác
export type ParameterReviewKind = 'CHANGE' | 'PROPOSAL'
export type ParameterReviewSource = 'OWNER' | 'TECHNICIAN' | 'FALSE_ALERT_REVIEW'

// Đề xuất khi có cảnh báo giả: các cảnh báo đã đếm, false_by trống là cảnh báo không giả
export interface FalseAlertEvidence {
  alert_id: Types.ObjectId
  at: Date
  title: string
  false_by?: 'REJECTED' | 'NOTHING_UNUSUAL' | 'FALSE_ALERT'
  reading?: Record<string, unknown>
}

// old_values là giá trị trước lần sửa đầu tiên (đề xuất: giá trị lúc đề xuất)
export interface IParameterReview extends Document {
  _id: Types.ObjectId
  target_id: Types.ObjectId
  zone_id?: Types.ObjectId
  house_id?: Types.ObjectId
  camera_node_id?: Types.ObjectId
  farm_id: Types.ObjectId
  group: ParameterGroup
  old_values: Record<string, unknown>
  new_values: Record<string, unknown>
  status: ParameterReviewStatus
  kind: ParameterReviewKind
  source?: ParameterReviewSource
  work_order_id?: Types.ObjectId
  alert_id?: Types.ObjectId
  evidence?: FalseAlertEvidence[]
  note?: string
  // Trống: hệ thống mở (đề xuất khi có cảnh báo giả)
  changed_by?: Types.ObjectId
  reviewed_by?: Types.ObjectId
  reviewed_at?: Date
  created_at: Date
  updated_at: Date
}

const parameterReviewSchema = new Schema<IParameterReview>(
  {
    target_id:      { type: Schema.Types.ObjectId, required: true },
    zone_id:        { type: Schema.Types.ObjectId, ref: 'Zone' },
    house_id:       { type: Schema.Types.ObjectId, ref: 'House' },
    camera_node_id: { type: Schema.Types.ObjectId, ref: 'CameraNode' },
    farm_id:        { type: Schema.Types.ObjectId, ref: 'Farm', required: true },
    group:          { type: String, enum: PARAMETER_GROUPS, required: true },
    old_values:  { type: Schema.Types.Mixed, required: true },
    new_values:  { type: Schema.Types.Mixed, required: true },
    status:      {
      type: String, enum: PARAMETER_REVIEW_STATUSES,
      default: 'PENDING_REVIEW',
    },
    // Bản ghi cũ không có kind là CHANGE
    kind:          { type: String, enum: ['CHANGE', 'PROPOSAL'] satisfies ParameterReviewKind[], default: 'CHANGE' },
    source:        { type: String, enum: ['OWNER', 'TECHNICIAN', 'FALSE_ALERT_REVIEW'] satisfies ParameterReviewSource[] },
    work_order_id: { type: Schema.Types.ObjectId, ref: 'WorkOrder' },
    alert_id:      { type: Schema.Types.ObjectId, ref: 'Alert' },
    evidence: {
      type: [{
        alert_id: { type: Schema.Types.ObjectId, ref: 'Alert', required: true },
        at:       { type: Date, required: true },
        title:    { type: String, required: true },
        false_by: { type: String, enum: ['REJECTED', 'NOTHING_UNUSUAL', 'FALSE_ALERT'] },
        reading:  { type: Schema.Types.Mixed },
        _id: false,
      }],
      default: undefined,
    },
    note:          { type: String },
    changed_by:  { type: Schema.Types.ObjectId, ref: 'User' },
    reviewed_by: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewed_at: { type: Date },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, versionKey: false },
)

parameterReviewSchema.index({ zone_id: 1, group: 1, status: 1 })
// Mỗi đối tượng, mỗi nhóm chỉ 1 mục đang chờ
parameterReviewSchema.index({ target_id: 1, group: 1 }, { unique: true, partialFilterExpression: { status: 'PENDING_REVIEW' } })
// Đề xuất mới cùng nguồn gộp vào đề xuất đang chờ; không chặn thay đổi đang chờ duyệt
parameterReviewSchema.index({ target_id: 1, group: 1, source: 1 }, { unique: true, partialFilterExpression: { status: 'PROPOSED' } })
parameterReviewSchema.index({ farm_id: 1, created_at: -1 })

export const ParameterReview = model<IParameterReview>('ParameterReview', parameterReviewSchema)
