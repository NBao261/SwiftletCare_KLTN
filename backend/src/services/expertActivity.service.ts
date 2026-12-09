import { AuditLog } from '@/models/auditLog.model'
import { User } from '@/models/user.model'
import { createInAppNotification, findRecipients } from '@/services/notification.service'
import { assertFarmAccess } from '@/utils/farmAccess.util'
import { PARAMETER_LABEL, formatVnDateTime, type ParameterField } from '@/utils/displayLabel.util'
import { paginate } from '@/utils/helpers.util'
import logger from '@/utils/logger.util'
import type { CurrentUser } from '@/types'

export const EXPERT_DECISION_ACTIONS = [
  'CONFIG_PROFILE_APPROVED',
  'THRESHOLD_UPDATED', 'FUZZY_TUNING_UPDATED', 'DETECTION_TUNING_UPDATED', 'BIRD_COUNT_TUNING_UPDATED',
  'COUNTING_RING_UPDATED', 'ALERT_VERDICT_SET', 'HEALTH_REPORT_CONCLUDED',
  'REVIEW_ACCEPTED', 'REVIEW_REVERTED', 'PROPOSAL_APPROVED', 'PROPOSAL_REJECTED', 'HEALTH_LEVELS_UPDATED',
  'WEATHER_RULES_UPDATED', 'COUNTING_SCHEDULE_UPDATED', 'WEATHER_RULES_PROPOSAL_REJECTED',
  'PROPOSAL_ACCEPTED', 'PARAMETER_PROPOSAL_REJECTED',
] as const
export type ExpertDecisionAction = typeof EXPERT_DECISION_ACTIONS[number]

// Ngưỡng và hệ số mờ của Farm Owner không vào lịch sử
export const BR22_ACTIONS: ExpertDecisionAction[] = [
  'DETECTION_TUNING_UPDATED', 'BIRD_COUNT_TUNING_UPDATED', 'COUNTING_RING_UPDATED', 'ALERT_VERDICT_SET',
  'HEALTH_LEVELS_UPDATED', 'WEATHER_RULES_UPDATED', 'COUNTING_SCHEDULE_UPDATED',
  // Đề xuất từ hiện trường Chủ nhà yến đã quyết trước khi chỉ chuyên gia chỉnh thông số
  'PROPOSAL_ACCEPTED', 'PARAMETER_PROPOSAL_REJECTED',
]

const VN_NUMBER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'chưa đặt'
  if (typeof value === 'boolean') return value ? 'bật' : 'tắt'
  if (typeof value === 'number') return VN_NUMBER.format(value)
  return String(value)
}

// Chỉ các khoá đổi giá trị, ghi bằng tên tham số người đọc được
export function formatChanges(before: object = {}, after: object = {}): string {
  const b = before as Record<string, unknown>
  const a = after as Record<string, unknown>
  return Object.keys(a)
    .filter(key => JSON.stringify(b[key]) !== JSON.stringify(a[key]))
    .map(key => {
      const label = Object.hasOwn(PARAMETER_LABEL, key) ? PARAMETER_LABEL[key as ParameterField] : key
      return `${label}: ${formatValue(b[key])} → ${formatValue(a[key])}`
    })
    .join('; ')
}

// Farm Owner làm thay thì không báo chính họ. Không throw
export async function notifyExpertDecision(
  user: CurrentUser, farmId: unknown, auditId: string | undefined,
  message: { what: string; place: string; detail?: string },
): Promise<void> {
  if (user.role !== 'DOMAIN_EXPERT') return
  try {
    const [owners, expert] = await Promise.all([
      findRecipients(String(farmId)), User.findById(user._id).select('full_name').lean(),
    ])
    const title = `Chuyên gia ${expert?.full_name ?? user.email} đã ${message.what}`
    const body = [`${message.place} lúc ${formatVnDateTime(new Date())}`, message.detail].filter(Boolean).join('. ')
    await Promise.all(owners.map(owner => createInAppNotification(String(owner._id), {
      title, body, scope: { farm_id: farmId }, ...(auditId && { ref: { kind: 'expert_decision' as const, id: auditId } }),
    })))
  } catch (err) {
    logger.warn('Báo Farm Owner về quyết định của chuyên gia thất bại', { err, farmId: String(farmId), what: message.what })
  }
}

export interface ExpertActivityQuery {
  farmId: string
  from?: string
  to?: string
  type?: ExpertDecisionAction
  zoneId?: string
  houseId?: string
  page?: string | number
  limit?: string | number
}

export async function listExpertActivity(user: CurrentUser, query: ExpertActivityQuery) {
  const farm = await assertFarmAccess(query.farmId, user)
  const expertActions = query.type ? [query.type] : [...EXPERT_DECISION_ACTIONS]
  const ownerActions = expertActions.filter(a => BR22_ACTIONS.includes(a))

  const filter: Record<string, unknown> = {
    farm_id: farm._id,
    // Đã có dòng REVIEW_*/PROPOSAL_* riêng: 1 quyết định 1 dòng
    'metadata.decided_in': { $exists: false },
    $or: [
      { actor_role: 'DOMAIN_EXPERT', action: { $in: expertActions } },
      { actor_role: 'FARM_OWNER', action: { $in: ownerActions } },
    ],
  }
  if (query.from || query.to) {
    filter.created_at = { ...(query.from && { $gte: new Date(query.from) }), ...(query.to && { $lte: new Date(query.to) }) }
  }
  if (query.zoneId) filter['metadata.zone_id'] = query.zoneId
  if (query.houseId) filter['metadata.house_id'] = query.houseId

  const { page, skip, limit } = paginate(query.page, query.limit)
  const [rows, total] = await Promise.all([
    AuditLog.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit)
      .populate<{ actor_id: { _id: unknown; full_name: string } | null }>('actor_id', 'full_name').lean(),
    AuditLog.countDocuments(filter),
  ])

  const records = rows.map(row => {
    const metadata = (row.metadata ?? {}) as Record<string, unknown>
    return {
      _id: String(row._id),
      action: row.action,
      actor: row.actor_id ? { _id: String(row.actor_id._id), full_name: row.actor_id.full_name } : null,
      actor_role: row.actor_role,
      target_type: row.target_type,
      target_id: row.target_id ? String(row.target_id) : undefined,
      zone_id: metadata.zone_id ?? null,
      house_id: metadata.house_id ?? null,
      metadata,
      created_at: row.created_at,
    }
  })
  return { records, total, page, limit }
}
