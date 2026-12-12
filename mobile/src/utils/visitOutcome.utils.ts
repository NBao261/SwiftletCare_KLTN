import type {
  AlertType,
  BirdCountTuning,
  CompleteWorkOrderInput,
  DetectionTuning,
  LocalPhoto,
  SiteCause,
  Thresholds,
  VisitOutcome,
  WorkOrder,
} from '@/types'
import { t } from '@/utils/i18n.utils'
import { getBirdCountTuningLabel, getDetectionTuningLabel, getThresholdKeyLabel } from '@/utils/label.utils'
import {
  BIRD_COUNT_TUNING_RULES,
  DETECTION_TUNING_RULES,
  THRESHOLD_RULES,
  parseNumberInput,
  validateNumber,
  type NumberRule,
} from '@/utils/settingsValidation.utils'

// Bộ phận hỏng và những gì đã thử dài tối đa (api-spec: part 200, tried_note 2000)
export const PART_MAX_LENGTH = 200
export const TRIED_NOTE_MAX_LENGTH = 2000

// Nhóm tham số mà một báo động giả đề xuất sửa, khớp FALSE_ALERT_GROUP của backend và web (OPS-FR-010)
export type FalseAlertGroup = 'thresholds' | 'detection' | 'return_rate_drop'

const FALSE_ALERT_GROUP: Partial<Record<AlertType, FalseAlertGroup>> = {
  THRESHOLD_BREACH: 'thresholds',
  NOISE_ANOMALY: 'detection',
  LOW_RETURN_RATE: 'return_rate_drop',
}

// Loại cảnh báo có tham số chỉnh được thì mới có kết cục báo động giả; loại khác backend trả 422
export function getFalseAlertGroup(alertType: AlertType | null | undefined): FalseAlertGroup | null {
  return alertType ? (FALSE_ALERT_GROUP[alertType] ?? null) : null
}

// Khoảng hợp lệ của từng tham số trong nhóm, cùng bảng với Cài đặt nhà
export function getProposalRules(group: FalseAlertGroup): Record<string, NumberRule> {
  if (group === 'thresholds') return THRESHOLD_RULES
  if (group === 'detection') return DETECTION_TUNING_RULES
  return BIRD_COUNT_TUNING_RULES
}

// Kết cục được chọn của một phiếu: chỉ phiếu sửa chữa; báo động giả chỉ khi cảnh báo có tham số chỉnh được, như web
export function getOutcomeOptions(workOrder: Pick<WorkOrder, 'kind' | 'alert_type'>): VisitOutcome[] {
  if (workOrder.kind !== 'REPAIR') return []
  const outcomes: VisitOutcome[] = ['FIXED']
  if (getFalseAlertGroup(workOrder.alert_type)) outcomes.push('FALSE_ALERT')
  outcomes.push('DEVICE_DAMAGED', 'NOT_RESOLVED')
  return outcomes
}

const OUTCOME_LABELS: Record<VisitOutcome, string> = {
  FIXED: 'Đã xử lý xong',
  FALSE_ALERT: 'Báo động giả',
  DEVICE_DAMAGED: 'Thiết bị hỏng',
  NOT_RESOLVED: 'Chưa xử lý được',
}

export function getOutcomeLabel(outcome: VisitOutcome): string {
  return t(OUTCOME_LABELS[outcome])
}

const GROUP_LABELS: Record<FalseAlertGroup, string> = {
  thresholds: 'Ngưỡng của Zone',
  detection: 'Tham số phát hiện của Zone',
  return_rate_drop: 'Mức giảm tỷ lệ về tổ của nhà',
}

export function getFalseAlertGroupLabel(group: FalseAlertGroup): string {
  return t(GROUP_LABELS[group])
}

// Tên và đơn vị của một tham số trong nhóm, cùng chữ với Cài đặt nhà
export function getProposalParameterLabel(group: FalseAlertGroup, key: string): { label: string; unit: string } {
  if (group === 'thresholds') return getThresholdKeyLabel(key as keyof Thresholds)
  if (group === 'detection') return getDetectionTuningLabel(key as keyof DetectionTuning)
  return getBirdCountTuningLabel(key as keyof BirdCountTuning)
}

// Phần form riêng của kết cục; mỗi ô giữ nguyên chữ người dùng gõ
export interface OutcomeForm {
  measuredValue: string
  proposed: Record<string, string>
  part: string
  // null: chưa chọn đã thay tại chỗ hay chưa
  replacedOnSite: boolean | null
  triedNote: string
}

export const EMPTY_OUTCOME_FORM: OutcomeForm = { measuredValue: '', proposed: {}, part: '', replacedOnSite: null, triedNote: '' }

// Các ô đề xuất đã gõ (bỏ ô trống), theo thứ tự của nhóm
function getFilledProposals(proposed: Record<string, string>): [string, string][] {
  return Object.entries(proposed).filter(([, text]) => text.trim() !== '')
}

interface OutcomeCheck {
  outcome: VisitOutcome
  form: OutcomeForm
  group: FalseAlertGroup | null
  // Cảnh báo thiết bị cần nguyên nhân khi đã sửa (ALERT-FR-018)
  isCauseRequired: boolean
  cause: SiteCause | null
  photoCount: number
}

// Câu lỗi đầu tiên của form theo kết cục, khớp kiểm của backend; gửi được thì null
export function validateOutcome({ outcome, form, group, isCauseRequired, cause, photoCount }: OutcomeCheck): string | null {
  if (outcome === 'FIXED') return isCauseRequired && !cause ? t('Chọn nguyên nhân tìm thấy tại chỗ') : null
  if (outcome === 'NOT_RESOLVED') return form.triedNote.trim() ? null : t('Ghi những gì đã thử')
  if (outcome === 'FALSE_ALERT') {
    if (!form.measuredValue.trim()) return t('Nhập số đo tại chỗ')
    if (parseNumberInput(form.measuredValue) === null) return t('Số đo tại chỗ phải là một số')
    const filled = getFilledProposals(form.proposed)
    if (filled.length === 0) return t('Sửa ít nhất một giá trị đề xuất')
    const rules = group ? getProposalRules(group) : {}
    for (const [key, text] of filled) {
      const rule = rules[key]
      if (rule && validateNumber(text, rule)) return t('Giá trị đề xuất ngoài khoảng cho phép')
    }
    return photoCount > 0 ? null : t('Kết cục này cần ít nhất một ảnh chụp tại chỗ')
  }
  if (!form.part.trim()) return t('Ghi bộ phận hỏng')
  if (form.replacedOnSite === null) return t('Chọn đã thay tại chỗ hay chưa')
  if (form.replacedOnSite && isCauseRequired && !cause) return t('Chọn nguyên nhân tìm thấy tại chỗ')
  return photoCount > 0 ? null : t('Kết cục này cần ít nhất một ảnh chụp tại chỗ')
}

interface CompleteBase {
  cause: SiteCause | null
  workNote: string
  photos: LocalPhoto[]
}

// Dữ liệu gửi POST /work-orders/{id}/done: mỗi kết cục chỉ gửi trường của nó, như web (toCompleteInput); phiếu không chọn kết cục
// (phòng ngừa, lắp đặt) thì outcome null và không gửi
export function toCompleteInput(outcome: VisitOutcome | null, form: OutcomeForm, base: CompleteBase): CompleteWorkOrderInput {
  const workNote = base.workNote.trim() || undefined
  if (outcome === 'NOT_RESOLVED') return { outcome, triedNote: form.triedNote.trim(), photos: [] }
  if (outcome === 'FALSE_ALERT') {
    const proposed = Object.fromEntries(
      getFilledProposals(form.proposed).map(([key, text]) => [key, parseNumberInput(text) ?? Number.NaN]),
    )
    return {
      outcome,
      measuredValue: parseNumberInput(form.measuredValue) ?? undefined,
      proposed,
      workNote,
      photos: base.photos,
    }
  }
  if (outcome === 'DEVICE_DAMAGED') {
    const replacedOnSite = form.replacedOnSite === true
    return {
      outcome,
      part: form.part.trim(),
      replacedOnSite,
      cause: replacedOnSite ? (base.cause ?? undefined) : undefined,
      workNote,
      photos: base.photos,
    }
  }
  return { outcome: outcome ?? undefined, cause: base.cause ?? undefined, workNote, photos: base.photos }
}
