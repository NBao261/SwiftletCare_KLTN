import type { Recommendation, RecommendationAction, RecommendationComparison, RecommendationStatus, RecommendationIndicator, RecommendationRule, RecommendationRuleInput, Thresholds } from '@/types'
import { t } from '@/utils/i18n.utils'
import { getFuzzyTuningLabel, getRecommendationIndicatorLabel, getThresholdKeyLabel } from '@/utils/label.utils'
import { formatStoredNumber, FUZZY_TUNING_RULES, parseNumberInput, THRESHOLD_RULES, toInputText, type FuzzyNumberKey, type NumberRule } from '@/utils/settingsValidation.utils'

const COMPARISON_SIGNS: Record<RecommendationComparison, string> = { GTE: '≥', LTE: '≤' }
// Tên luật: bản chụp lúc mở, khuyến nghị cũ thì lấy từ luật backend kèm ở danh sách
export function getRecommendationRuleName(recommendation: Recommendation): string {
  if (recommendation.rule_snapshot) return recommendation.rule_snapshot.name
  return typeof recommendation.rule_id === 'string' ? '_' : recommendation.rule_id.name
}
// Hành động của khuyến nghị (theo bản chụp của luật lúc mở); không đọc được thì null
export function getRecommendationAction(recommendation: Recommendation): RecommendationAction | null {
  if (recommendation.rule_snapshot) return recommendation.rule_snapshot.action
  return typeof recommendation.rule_id === 'string' ? null : recommendation.rule_id.action
}
// Giá trị kèm đơn vị, bỏ số 0 thừa: "80 %", "1,5 giờ"; đơn vị trống thì chỉ có số
function formatWithUnit(value: number, unit: string): string {
  const trimmed = unit.trim()
  return trimmed ? `${formatStoredNumber(value)} ${trimmed}` : formatStoredNumber(value)
}
// Câu mô tả việc sẽ xảy ra khi chấp nhận: mở phiếu có tiêu đề, hoặc đổi một ngưỡng / hệ số cho mọi khu vực của nhà
export function describeRecommendationAction(action: RecommendationAction | null): string {
  if (!action) return '_'
  if (action.type === 'WORK_ORDER') return t('Mở phiếu công việc: {title}', { title: action.title })
  const { label, unit } = action.group === 'thresholds' ? getThresholdKeyLabel(action.key) : getFuzzyTuningLabel(action.key)
  return t('Đổi {parameter} thành {value} cho mọi khu vực của nhà', {
    parameter: label.toLowerCase(),
    value: formatWithUnit(action.value, unit),
  })
}
// Điều kiện của luật: "Thời gian trong ngưỡng ≤ 75 % trong 3 ngày liền"
export function describeRecommendationCondition(recommendation: Recommendation): string {
  const { indicator, comparison, value, window_days: windowDays } = recommendation.evidence
  const { label, unit } = getRecommendationIndicatorLabel(indicator)
  return t('{indicator} {sign} {value} trong {days} ngày liền', {
    indicator: label,
    sign: COMPARISON_SIGNS[comparison],
    value: formatWithUnit(value, unit),
    days: windowDays,
  })
}
// Giá trị một ngày của bằng chứng kèm đơn vị; thiếu số thì "_"
export function formatEvidenceValue(recommendation: Recommendation, value: number | null): string {
  if (value === null) return '_'
  return formatWithUnit(value, getRecommendationIndicatorLabel(recommendation.evidence.indicator).unit)
}
// Mức thay đổi của hiệu quả kèm dấu và đơn vị: "+2,5 %", "−1 giờ"; thiếu số thì "_"
export function formatEvidenceChange(recommendation: Recommendation, value: number | null): string {
  if (value === null) return '_'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${formatEvidenceValue(recommendation, Math.abs(value))}`
}
// Tab trạng thái như web: chờ quyết định trước, 'all' = mọi trạng thái
export type RecommendationStatusFilter = RecommendationStatus | 'all'
export const RECOMMENDATION_STATUS_FILTERS: readonly RecommendationStatusFilter[] = [
  'OPEN',
  'ACCEPTED',
  'MEASURED',
  'REJECTED',
  'EXPIRED',
  'all',
]
// Trạng thái gửi lên GET /recommendations của một tab; 'all' không gửi
export function getRecommendationStatusQuery(filter: RecommendationStatusFilter): RecommendationStatus | undefined {
  return filter === 'all' ? undefined : filter
}
// Khoảng giá trị của chỉ số trong luật, khớp RULE_VALUE_LIMITS của backend (như web recommendationRule.validation)
export const RULE_VALUE_LIMITS: Record<RecommendationIndicator, NumberRule> = {
  TIME_IN_RANGE: { min: 0, max: 100 },
  AIR_HOURS_OVER: { min: 0, max: 24 },
  RETURN_RATE: { min: 0, max: 200 },
  NOISE_EPISODES: { min: 0, max: 1000 },
  MISTING_INEFFECTIVE: { min: 0, max: 1000 },
}
export const RULE_WINDOW_RULE: NumberRule = { min: 1, max: 30, integer: true }
export const RULE_NAME_MAX_LENGTH = 50
export const RULE_SOURCE_MAX_LENGTH = 500
// Tiêu đề phiếu công việc của luật, như route /work-orders
export const RULE_TITLE_MAX_LENGTH = 200
// Bản nháp của form luật: ô số giữ chuỗi để còn biết ô bỏ trống
export interface RuleDraft {
  name: string
  indicator: RecommendationIndicator
  comparison: RecommendationComparison
  value: string
  windowDays: string
  actionType: 'WORK_ORDER' | 'PARAMETER_CHANGE'
  title: string
  group: 'thresholds' | 'fuzzy'
  key: string
  actionValue: string
  source: string
}
export type RuleDraftErrors = Partial<Record<'name' | 'value' | 'windowDays' | 'title' | 'key' | 'actionValue' | 'source', string>>
const outOfRange = (text: string, rule: NumberRule): boolean => {
  const value = parseNumberInput(text)
  return value === null || value < rule.min || value > rule.max || (rule.integer === true && !Number.isInteger(value))
}
// Khoảng của khoá tham số mà luật đổi; khoá lạ thì null
export function getRuleParameterRule(group: RuleDraft['group'], key: string): NumberRule | null {
  const rules: Record<string, NumberRule> = group === 'thresholds' ? THRESHOLD_RULES : FUZZY_TUNING_RULES
  return rules[key] ?? null
}
// Cùng luật với backend: lỗi theo ô, rỗng là hợp lệ
export function validateRuleDraft(draft: RuleDraft): RuleDraftErrors {
  const errors: RuleDraftErrors = {}
  const range = (rule: NumberRule) => t('Trong khoảng {min}–{max}', { min: rule.min, max: rule.max })
  if (!draft.name.trim()) errors.name = t('Không được để trống')
  else if (draft.name.trim().length > RULE_NAME_MAX_LENGTH) errors.name = t('Tối đa {max} ký tự', { max: RULE_NAME_MAX_LENGTH })
  const valueRule = RULE_VALUE_LIMITS[draft.indicator]
  if (draft.value.trim() === '') errors.value = t('Không được để trống')
  else if (outOfRange(draft.value, valueRule)) errors.value = range(valueRule)
  if (draft.windowDays.trim() === '') errors.windowDays = t('Không được để trống')
  else if (outOfRange(draft.windowDays, RULE_WINDOW_RULE)) errors.windowDays = range(RULE_WINDOW_RULE)
  if (!draft.source.trim()) errors.source = t('Ghi luật lấy từ đâu')
  else if (draft.source.trim().length > RULE_SOURCE_MAX_LENGTH) errors.source = t('Tối đa {max} ký tự', { max: RULE_SOURCE_MAX_LENGTH })
  if (draft.actionType === 'WORK_ORDER') {
    if (!draft.title.trim()) errors.title = t('Không được để trống')
    else if (draft.title.trim().length > RULE_TITLE_MAX_LENGTH) errors.title = t('Tối đa {max} ký tự', { max: RULE_TITLE_MAX_LENGTH })
  } else {
    const parameterRule = getRuleParameterRule(draft.group, draft.key)
    // Cửa sổ điều khiển là số giây nguyên, như backend
    const rule = parameterRule && draft.key === 'fuzzy_window_sec' ? { ...parameterRule, integer: true } : parameterRule
    if (!rule) errors.key = t('Chọn tham số')
    else if (draft.actionValue.trim() === '') errors.actionValue = t('Không được để trống')
    else if (outOfRange(draft.actionValue, rule)) errors.actionValue = range(rule)
  }
  return errors
}
// Luật mới: ô trống; hoặc bản nháp của một luật đang có
export function createRuleDraft(rule?: RecommendationRule): RuleDraft {
  const action = rule?.action
  return {
    name: rule?.name ?? '',
    indicator: rule?.indicator ?? 'RETURN_RATE',
    comparison: rule?.comparison ?? 'LTE',
    value: rule ? toInputText(rule.value) : '',
    windowDays: rule ? String(rule.window_days) : '3',
    actionType: action?.type ?? 'WORK_ORDER',
    title: action?.type === 'WORK_ORDER' ? action.title : '',
    group: action?.type === 'PARAMETER_CHANGE' ? action.group : 'thresholds',
    key: action?.type === 'PARAMETER_CHANGE' ? action.key : '',
    actionValue: action?.type === 'PARAMETER_CHANGE' ? toInputText(action.value) : '',
    source: rule?.source ?? '',
  }
}
// Bản nháp đã kiểm thành thân request (api-spec RecommendationRuleInput); active bỏ trống thì backend tự quyết (POST bật, PUT giữ)
export function ruleInputOf(draft: RuleDraft, active?: boolean): RecommendationRuleInput {
  const base = {
    name: draft.name.trim(),
    indicator: draft.indicator,
    comparison: draft.comparison,
    value: parseNumberInput(draft.value) as number,
    window_days: parseNumberInput(draft.windowDays) as number,
    source: draft.source.trim(),
    ...(active === undefined ? {} : { active }),
  }
  const actionValue = parseNumberInput(draft.actionValue) as number
  if (draft.actionType === 'WORK_ORDER') return { ...base, action: { type: 'WORK_ORDER', title: draft.title.trim() } }
  if (draft.group === 'thresholds') {
    return { ...base, action: { type: 'PARAMETER_CHANGE', group: 'thresholds', key: draft.key as keyof Thresholds, value: actionValue } }
  }
  return { ...base, action: { type: 'PARAMETER_CHANGE', group: 'fuzzy', key: draft.key as FuzzyNumberKey, value: actionValue } }
}
// Bật / tắt gửi lại cả luật (PUT thay toàn bộ) với active mới
export function toggledRuleInput(rule: RecommendationRule): RecommendationRuleInput {
  return ruleInputOf(createRuleDraft(rule), !rule.active)
}
// Điều kiện của một luật: "Tỷ lệ về tổ ≤ 60 % trong 3 ngày liền"
export function describeRuleCondition(rule: Pick<RecommendationRuleInput, 'indicator' | 'comparison' | 'value' | 'window_days'>): string {
  const { label, unit } = getRecommendationIndicatorLabel(rule.indicator)
  return t('{indicator} {sign} {value} trong {days} ngày liền', {
    indicator: label,
    sign: COMPARISON_SIGNS[rule.comparison],
    value: formatWithUnit(rule.value, unit),
    days: rule.window_days,
  })
}
