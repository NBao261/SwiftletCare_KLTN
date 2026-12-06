import { Schema, model, Document, Types } from 'mongoose'
import type { FuzzyTuning } from '@/types'

export type CoefficientProposalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED'
// OWNER: Chủ nhà yến gửi gợi ý; SWITCHING_REVIEW: rà soát đóng cắt mỗi ngày mở, không có người gửi
export type CoefficientProposalSource = 'OWNER' | 'SWITCHING_REVIEW'

// giá trị chụp lúc gửi để chuyên gia duyệt đúng cái Farm Owner đã thấy
export interface ICoefficientProposal extends Document {
  _id: Types.ObjectId
  zone_id: Types.ObjectId
  farm_id: Types.ObjectId
  submitted_by?: Types.ObjectId
  source?: CoefficientProposalSource
  // Rà soát đóng cắt: ngày được rà (YYYY-MM-DD giờ Việt Nam), job chạy trễ vẫn tìm đúng ngày
  review_date?: string
  suggested_values: Partial<FuzzyTuning>
  current_values: FuzzyTuning
  predicted?: Record<string, number>
  status: CoefficientProposalStatus
  note?: string
  decided_by?: Types.ObjectId
  decided_at?: Date
  created_at: Date
  updated_at: Date
}

const coefficientProposalSchema = new Schema<ICoefficientProposal>(
  {
    zone_id:          { type: Schema.Types.ObjectId, ref: 'Zone', required: true },
    farm_id:          { type: Schema.Types.ObjectId, ref: 'Farm', required: true },
    submitted_by:     { type: Schema.Types.ObjectId, ref: 'User' },
    // Bản ghi cũ không có source là OWNER
    source:           { type: String, enum: ['OWNER', 'SWITCHING_REVIEW'] satisfies CoefficientProposalSource[] },
    review_date:      { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    suggested_values: { type: Schema.Types.Mixed, required: true },
    current_values:   { type: Schema.Types.Mixed, required: true },
    predicted:        { type: Schema.Types.Mixed },
    status:           {
      type: String, enum: ['PROPOSED', 'APPROVED', 'REJECTED', 'SUPERSEDED'] satisfies CoefficientProposalStatus[],
      default: 'PROPOSED',
    },
    note:             { type: String, trim: true },
    decided_by:       { type: Schema.Types.ObjectId, ref: 'User' },
    decided_at:       { type: Date },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, versionKey: false },
)

coefficientProposalSchema.index({ zone_id: 1, status: 1 })
coefficientProposalSchema.index({ zone_id: 1 }, { unique: true, partialFilterExpression: { status: 'PROPOSED' } })
coefficientProposalSchema.index({ farm_id: 1, created_at: -1 })

export const CoefficientProposal = model<ICoefficientProposal>('CoefficientProposal', coefficientProposalSchema)
