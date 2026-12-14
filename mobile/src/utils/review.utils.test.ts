import { describe, expect, it } from '@jest/globals'
import type { ParameterReview } from '@/types'
import {
  buildProposalDraft,
  getProposalFields,
  getProposalKeys,
  getReviewRowTitle,
  getReviewSourceLabel,
  hasProposedNumbers,
  isParameterProposal,
  readProposalValues,
} from '@/utils/review.utils'

type ReviewPart = Pick<ParameterReview, 'kind' | 'status' | 'group' | 'new_values' | 'old_values'>

// Đề xuất của kỹ thuật viên sau lần tới nhà báo động giả: ngưỡng nhiệt độ cao
const TECHNICIAN_PROPOSAL: ReviewPart = {
  kind: 'PROPOSAL',
  status: 'PROPOSED',
  group: 'thresholds',
  old_values: { temp_max: 30 },
  new_values: { temp_max: 31.5 },
}

describe('isParameterProposal', () => {
  it('nhận ra đề xuất theo kind, và mục cũ không có kind theo trạng thái', () => {
    expect(isParameterProposal(TECHNICIAN_PROPOSAL)).toBe(true)
    expect(isParameterProposal({ status: 'PROPOSED' })).toBe(true)
    expect(isParameterProposal({ status: 'PENDING_REVIEW' })).toBe(false)
    expect(isParameterProposal({ kind: 'CHANGE', status: 'ACCEPTED' })).toBe(false)
  })
})

describe('getReviewRowTitle', () => {
  it('đề xuất ghi "Đề xuất sửa", thay đổi chỉ ghi tên nhóm', () => {
    expect(getReviewRowTitle(TECHNICIAN_PROPOSAL)).toContain('Đề xuất sửa')
    expect(getReviewRowTitle({ ...TECHNICIAN_PROPOSAL, kind: 'CHANGE', status: 'PENDING_REVIEW' })).not.toContain('Đề xuất sửa')
  })
})

describe('getReviewSourceLabel', () => {
  it('ghi đúng nguồn, bản ghi cũ không có nguồn là chủ trại', () => {
    expect(getReviewSourceLabel('TECHNICIAN')).toBe('Kỹ thuật viên')
    expect(getReviewSourceLabel('FALSE_ALERT_REVIEW')).toBe('Rà soát báo động giả')
    expect(getReviewSourceLabel(null)).toBe('Chủ trại')
  })
})

describe('getProposalKeys và buildProposalDraft', () => {
  it('lấy khoá có số đề xuất, điền sẵn số đề xuất', () => {
    expect(getProposalKeys(TECHNICIAN_PROPOSAL)).toEqual(['temp_max'])
    expect(buildProposalDraft(TECHNICIAN_PROPOSAL)).toEqual({ temp_max: '31,5' })
  })

  it('rà soát báo động giả không kèm số: dùng khoá và số đang dùng', () => {
    const review: ReviewPart = { ...TECHNICIAN_PROPOSAL, new_values: {}, old_values: { noise_margin_db: 12, other: 'x' } }
    const withDetection = { ...review, group: 'detection' as const }
    expect(hasProposedNumbers(withDetection)).toBe(false)
    expect(getProposalKeys(withDetection)).toEqual(['noise_margin_db'])
    expect(buildProposalDraft(withDetection)).toEqual({ noise_margin_db: '12' })
  })

  it('nhóm không sửa được từ hiện trường thì không có ô', () => {
    expect(getProposalKeys({ ...TECHNICIAN_PROPOSAL, group: 'fuzzy' })).toEqual([])
  })
})

describe('readProposalValues', () => {
  const fields = getProposalFields(TECHNICIAN_PROPOSAL)

  it('đọc số dấu phẩy thành số', () => {
    expect(readProposalValues({ temp_max: '32,5' }, fields)).toEqual({ values: { temp_max: 32.5 } })
  })

  it('ô trống hoặc ngoài khoảng thì báo lỗi kèm tên ô', () => {
    const empty = readProposalValues({ temp_max: '' }, fields)
    expect('error' in empty && empty.error).toBeTruthy()
    const outOfRange = readProposalValues({ temp_max: '500' }, fields)
    expect('error' in outOfRange).toBe(true)
  })
})
