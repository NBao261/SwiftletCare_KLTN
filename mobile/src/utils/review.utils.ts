import type { ParameterReview, ParameterReviewEvidence, ParameterReviewGroup, ParameterReviewSource } from '@/types'
import { t } from '@/utils/i18n.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import { parseNumberInput, toInputText, validateNumber, type NumberRule } from '@/utils/settingsValidation.utils'
import { getProposalParameterLabel, getProposalRules, type FalseAlertGroup } from '@/utils/visitOutcome.utils'

// Đề xuất sửa thông số chưa áp (OPS-FR-010): mục cũ không có kind nên xét cả trạng thái chỉ đề xuất mới có
export function isParameterProposal(review: Pick<ParameterReview, 'kind' | 'status'>): boolean {
  return review.kind === 'PROPOSAL' || review.status === 'PROPOSED' || review.status === 'REJECTED'
}

// Nhóm đề xuất được từ hiện trường; nhóm khác (hệ số, lịch đếm…) không có ô sửa
export function getProposalGroup(group: ParameterReviewGroup): FalseAlertGroup | null {
  return group === 'thresholds' || group === 'detection' || group === 'return_rate_drop' ? group : null
}

export function getReviewSourceLabel(source: ParameterReviewSource | null | undefined): string {
  if (source === 'TECHNICIAN') return t('Kỹ thuật viên')
  if (source === 'FALSE_ALERT_REVIEW') return t('Rà soát báo động giả')
  return t('Chủ trại')
}

// Tiêu đề dòng của một mục duyệt, như hàng việc chờ của backend: "Đề xuất sửa …" hoặc tên nhóm
export function getReviewRowTitle(review: Pick<ParameterReview, 'kind' | 'status' | 'group'>): string {
  const groupLabel = getParameterReviewGroupLabel(review.group)
  return isParameterProposal(review) ? t('Đề xuất sửa: {group}', { group: groupLabel }) : groupLabel
}

// Các khoá có ô sửa: số đề xuất nếu có, không thì giá trị đang dùng (rà soát báo động giả không kèm số); chỉ khoá có luật kiểm
export function getProposalKeys(review: Pick<ParameterReview, 'group' | 'new_values' | 'old_values'>): string[] {
  const group = getProposalGroup(review.group)
  if (!group) return []
  const rules = getProposalRules(group)
  const proposedKeys = Object.keys(review.new_values ?? {}).filter(key => key in rules)
  if (proposedKeys.length > 0) return proposedKeys
  return Object.keys(review.old_values ?? {}).filter(key => key in rules)
}

// Đề xuất có kèm số chưa: không có thì người quyết phải nhập số trước khi áp
export function hasProposedNumbers(review: Pick<ParameterReview, 'new_values'>): boolean {
  return Object.values(review.new_values ?? {}).some(value => typeof value === 'number')
}

// Ô nhập ban đầu: số đề xuất, không có thì số đang dùng
export function buildProposalDraft(review: Pick<ParameterReview, 'group' | 'new_values' | 'old_values'>): Record<string, string> {
  const draft: Record<string, string> = {}
  for (const key of getProposalKeys(review)) {
    const proposed = review.new_values?.[key]
    const current = review.old_values?.[key]
    const value = typeof proposed === 'number' ? proposed : typeof current === 'number' ? current : undefined
    draft[key] = toInputText(value)
  }
  return draft
}

export interface ProposalFieldInfo {
  key: string
  label: string
  unit: string
  rule: NumberRule
  // Giá trị đang dùng, để người quyết so
  current: number | null
}

// Nhãn, đơn vị, luật và giá trị hiện tại của từng ô
export function getProposalFields(review: Pick<ParameterReview, 'group' | 'new_values' | 'old_values'>): ProposalFieldInfo[] {
  const group = getProposalGroup(review.group)
  if (!group) return []
  const rules = getProposalRules(group)
  return getProposalKeys(review).map(key => {
    const { label, unit } = getProposalParameterLabel(group, key)
    const current = review.old_values?.[key]
    return { key, label, unit, rule: rules[key], current: typeof current === 'number' ? current : null }
  })
}

// Đọc các ô thành số gửi backend; ô sai thì trả câu lỗi của ô đầu tiên sai (backend còn kiểm thêm, ví dụ ngưỡng dưới < ngưỡng trên)
export function readProposalValues(
  draft: Record<string, string>,
  fields: Pick<ProposalFieldInfo, 'key' | 'label' | 'rule'>[],
): { values: Record<string, number> } | { error: string } {
  const values: Record<string, number> = {}
  for (const field of fields) {
    const text = draft[field.key] ?? ''
    const error = validateNumber(text, field.rule)
    if (error) return { error: `${field.label}: ${error}` }
    const value = parseNumberInput(text)
    if (value !== null) values[field.key] = value
  }
  return { values }
}

// Một cảnh báo của rà soát báo động giả: vì sao được đếm là giả
export function getEvidenceReasonLabel(falseBy: ParameterReviewEvidence['false_by']): string {
  if (falseBy === 'REJECTED') return t('Chuyên gia bác bỏ')
  if (falseBy === 'NOTHING_UNUSUAL') return t('Tại chỗ không thấy gì lạ')
  if (falseBy === 'FALSE_ALERT') return t('Báo động giả lúc tới nhà')
  return t('Không phải báo động giả')
}
