import type {
  BirdCountTuning,
  ChangeReviewStatus,
  CoefficientProposal,
  DetectionTuning,
  ExpertActivityEntry,
  FarmMember,
  InvitedRole,
  FuzzyTuning,
  HealthLevels,
  ParameterReview,
  ProposalStatus,
  Thresholds,
} from '@/types'
import {
  getAlertTypeLabelOrOther,
  getBirdCountTuningLabel,
  getDetectionTuningLabel,
  getFuzzyTuningLabel,
  getHealthLevelLabel,
  getRoleLabel,
  getThresholdKeyLabel,
} from '@/utils/label.utils'
import { formatDayWindowsInline } from '@/utils/countingSchedule.utils'
import { formatDateTime } from '@/utils/date.utils'
import { formatPercentValue } from '@/utils/number.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const DAY_MS = 24 * 60 * 60 * 1000

// Tên các loại quyết định trong lịch sử hoạt động chuyên gia (EXPERT-FR-009) — khoá là mã action của GET /expert-activity. Cùng
// chữ và thứ tự với ô lọc của trang Lịch sử quyết định trên web (user, 05/12/2026); loại cuối web chưa có
const EXPERT_ACTION_LABELS: Record<string, string> = {
  ALERT_VERDICT_SET: 'Kiểm chứng cảnh báo',
  THRESHOLD_UPDATED: 'Ngưỡng môi trường',
  FUZZY_TUNING_UPDATED: 'Hệ số mờ',
  DETECTION_TUNING_UPDATED: 'Tham số phát hiện',
  BIRD_COUNT_TUNING_UPDATED: 'Mức giảm tỷ lệ chim về',
  COUNTING_RING_UPDATED: 'Vòng đếm camera',
  COUNTING_SCHEDULE_UPDATED: 'Lịch đếm chim',
  HEALTH_REPORT_CONCLUDED: 'Kết luận báo cáo',
  HEALTH_LEVELS_UPDATED: 'Mức chỉ số sức khoẻ',
  WEATHER_RULES_UPDATED: 'Luật phun sương theo thời tiết',
  REVIEW_ACCEPTED: 'Giữ thay đổi của chủ nhà yến',
  REVIEW_REVERTED: 'Hoàn tác thay đổi của chủ nhà yến',
  PROPOSAL_APPROVED: 'Duyệt đề xuất hệ số mờ',
  PROPOSAL_REJECTED: 'Từ chối đề xuất hệ số mờ',
  CONFIG_PROFILE_APPROVED: 'Duyệt hồ sơ cấu hình',
  WEATHER_RULES_PROPOSAL_REJECTED: 'Từ chối đề xuất luật thời tiết',
}

// Các loại quyết định để lọc lịch sử (enum type của GET /expert-activity), theo thứ tự hiện trong bảng chọn
export const EXPERT_ACTION_TYPES: readonly string[] = Object.keys(EXPERT_ACTION_LABELS)

// Trạng thái mục chờ duyệt (§6.10) và đề xuất gợi ý (§6.11), cùng chữ với trang Duyệt & đề xuất của web
const REVIEW_STATUS_LABELS: Record<ChangeReviewStatus | ProposalStatus, string> = {
  PENDING_REVIEW: 'Chờ duyệt',
  ACCEPTED: 'Đã giữ',
  REVERTED: 'Đã hoàn tác',
  ADJUSTED: 'Chuyên gia đã chỉnh',
  PROPOSED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt và áp dụng',
  REJECTED: 'Đã từ chối',
  SUPERSEDED: 'Đã bị thay thế',
}

// Mã action lạ (backend thêm loại mới) thì ghi chung "Quyết định khác"
export function getExpertActionLabel(action: string): string {
  return t(EXPERT_ACTION_LABELS[action] ?? 'Quyết định khác')
}

export function getReviewStatusLabel(status: ChangeReviewStatus | ProposalStatus): string {
  return t(REVIEW_STATUS_LABELS[status])
}

// Mục còn chờ chuyên gia xử lý
export function isReviewPending(status: ChangeReviewStatus | ProposalStatus): boolean {
  return status === 'PENDING_REVIEW' || status === 'PROPOSED'
}

// Kết quả phán quyết trong metadata của ALERT_VERDICT_SET; không có thì null
export function getActivityVerdict(metadata: Record<string, unknown> | undefined): 'CONFIRMED' | 'REJECTED' | null {
  const result = metadata?.result
  return result === 'CONFIRMED' || result === 'REJECTED' ? result : null
}

// Tên vai trò được mời (lời mời đang chờ)
export function getInvitedRoleLabel(role: InvitedRole): string {
  if (role === 'DOMAIN_EXPERT') return t('Chuyên gia')
  if (role === 'FARM_TECHNICIAN') return t('Kỹ thuật viên nhà yến')
  return t('Đồng sở hữu')
}

// Một câu về quyền của vai trò được mời (Report 3 §2.4), hiện dưới ô chọn vai trò khi mời. Kỹ thuật viên chưa làm được gì tới
// khi được giao nhà (AUTH-FR-013); màn giao nhà hiện có ở bản web
export function getInvitedRoleDescription(role: InvitedRole): string {
  if (role === 'DOMAIN_EXPERT') {
    return t('Chuyên gia xem toàn farm, kiểm chứng cảnh báo suy luận, chỉnh ngưỡng và tham số; không điều khiển relay.')
  }
  if (role === 'FARM_TECHNICIAN') {
    return t('Kỹ thuật viên chỉ làm ở nhà được giao: nhận và xác nhận cảnh báo, bật tắt thiết bị; không sửa cài đặt. Nhận lời mời xong, giao nhà cho họ trên bản web.')
  }
  return t('Đồng sở hữu có quyền như chủ trại, trừ xoá farm và mời, gỡ thành viên.')
}

// Vai trò của một thành viên trong farm: chủ chính, đồng sở hữu, chuyên gia hoặc kỹ thuật viên (member cũ không có role là đồng
// sở hữu)
export function getMemberRoleLabel(member: FarmMember, ownerId: string): string {
  if (member.is_primary || member.user_id === ownerId) return t('Chủ chính')
  return getInvitedRoleLabel(member.role ?? 'FARM_OWNER')
}

// Nhóm của thành viên khi xếp danh sách: chủ chính → đồng sở hữu → chuyên gia → kỹ thuật viên
const MEMBER_ROLE_RANK: Record<InvitedRole, number> = { FARM_OWNER: 1, DOMAIN_EXPERT: 2, FARM_TECHNICIAN: 3 }

// Thứ tự danh sách thành viên theo nhóm trên, cùng nhóm thì vào trước đứng trước
export function sortMembers(members: FarmMember[], ownerId: string): FarmMember[] {
  const rank = (member: FarmMember) =>
    member.is_primary || member.user_id === ownerId ? 0 : MEMBER_ROLE_RANK[member.role ?? 'FARM_OWNER']
  return [...members].sort((first, second) => rank(first) - rank(second) || first.joined_at.localeCompare(second.joined_at))
}

// Đếm thành viên theo nhóm của danh sách (chủ chính, đồng sở hữu, chuyên gia, kỹ thuật viên), chỉ ghi nhóm có người:
// "1 chủ chính · 2 kỹ thuật viên nhà yến"
export function summarizeMembers(members: FarmMember[], ownerId: string): string {
  const countByLabel = new Map<string, number>()
  for (const member of sortMembers(members, ownerId)) {
    const label = getMemberRoleLabel(member, ownerId)
    countByLabel.set(label, (countByLabel.get(label) ?? 0) + 1)
  }
  return [...countByLabel].map(([label, count]) => `${count} ${label.toLowerCase()}`).join(' · ')
}

// Số ngày còn lại tới một hạn (lời mời 7 ngày, yêu cầu xoá 30 ngày); đã quá hạn thì 0
export function getDaysLeft(deadline: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(deadline) - now) / DAY_MS))
}

// Hạn Administrator phải xử lý yêu cầu xoá tài khoản: 30 ngày sau khi gửi (AUTH-FR-012)
const DELETION_DEADLINE_DAYS = 30

export function getDeletionDeadline(requestedAt: string): string {
  return new Date(Date.parse(requestedAt) + DELETION_DEADLINE_DAYS * DAY_MS).toISOString()
}

// Tên và đơn vị của một khoá giá trị trong nhật ký (ngưỡng, hệ số điều khiển, tham số phát hiện, đếm chim) — đúng tên trường
// backend lưu ở metadata.before / after. Khoá lạ thì null: không bao giờ hiện mã trường thô
const THRESHOLD_KEYS = new Set<string>(['temp_min', 'temp_max', 'humidity_min', 'humidity_max', 'light_max', 'nh3_max', 'co2_max'])
const FUZZY_KEYS = new Set<string>(['fuzzy_humidity_band', 'fuzzy_temp_band', 'fuzzy_fan_dry_level', 'fuzzy_window_sec', 'fuzzy_input_filter'])
const DETECTION_KEYS = new Set<string>(['noise_margin_db', 'noise_min_sec', 'pump_dry_on_sec', 'pump_dry_min_rise_pct', 'speaker_drop_pct'])
const BIRD_COUNT_KEYS = new Set<string>(['return_rate_drop_pct'])
const HEALTH_LEVEL_KEYS = new Set<string>([
  'in_range_slight_pct',
  'in_range_clear_pct',
  'air_slight_h',
  'air_clear_h',
  'noise_slight',
  'noise_clear',
])

export function getChangeKeyLabel(key: string): { label: string; unit: string } | null {
  if (THRESHOLD_KEYS.has(key)) return getThresholdKeyLabel(key as keyof Thresholds)
  if (FUZZY_KEYS.has(key)) return getFuzzyTuningLabel(key as keyof FuzzyTuning)
  if (DETECTION_KEYS.has(key)) return getDetectionTuningLabel(key as keyof DetectionTuning)
  if (BIRD_COUNT_KEYS.has(key)) return getBirdCountTuningLabel(key as keyof BirdCountTuning)
  if (HEALTH_LEVEL_KEYS.has(key)) {
    // Đơn vị mức sức khỏe không có dấu cách đầu ("giờ", "đợt") nên thêm vào, trừ "%" viết liền số
    const { label, unit } = getHealthLevelLabel(key as keyof HealthLevels)
    return { label, unit: unit === '%' ? unit : ` ${unit}` }
  }
  return null
}

// Một giá trị trong nhật ký: số theo kiểu Việt Nam kèm đơn vị, công tắc là Bật / Tắt, không có thì "_"
function formatChangeValue(value: unknown, unit: string): string {
  if (typeof value === 'number' && Number.isFinite(value)) return `${formatStoredNumber(value)}${unit}`
  if (typeof value === 'boolean') return value ? t('Bật') : t('Tắt')
  return '_'
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null

// Các dòng "Độ ẩm thấp nhất: 75% → 80%" cho mọi giá trị đổi giữa before và after; giá trị không đổi thì bỏ
function describeValueChanges(before: unknown, after: unknown): string[] {
  const afterValues = asRecord(after)
  if (!afterValues) return []
  const beforeValues = asRecord(before) ?? {}
  const lines: string[] = []
  for (const [key, newValue] of Object.entries(afterValues)) {
    const oldValue = beforeValues[key]
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) continue
    const keyLabel = getChangeKeyLabel(key)
    if (!keyLabel) continue
    lines.push(
      oldValue === undefined || oldValue === null
        ? `${keyLabel.label}: ${formatChangeValue(newValue, keyLabel.unit)}`
        : `${keyLabel.label}: ${formatChangeValue(oldValue, keyLabel.unit)} → ${formatChangeValue(newValue, keyLabel.unit)}`,
    )
  }
  return lines
}

// Thay đổi chủ trại chờ duyệt (old_values → new_values) và gợi ý hệ số đã gửi (current_values → suggested_values): cùng cách ghi
// "chỉ số: cũ → mới" như lịch sử quyết định
export function describeValueDiff(oldValues: unknown, newValues: unknown): string[] {
  return describeValueChanges(oldValues, newValues)
}

// Đoạn "khoá cũ → mới" backend viết trong nội dung thông báo (formatChanges của expertActivity.service, ví dụ
// "humidity_min 75 → 80, fuzzy_input_filter true → false"): đổi sang "Độ ẩm thấp nhất: 75% → 80%". Khoá lạ giữ nguyên
const RAW_CHANGE_PATTERN = /\b([a-z][a-z0-9_]*) (-?\d+(?:\.\d+)?|true|false|null) → (-?\d+(?:\.\d+)?|true|false|null)/g

const parseRawValue = (raw: string): unknown => (raw === 'null' ? null : raw === 'true' ? true : raw === 'false' ? false : Number(raw))

export function humanizeChangeText(text: string): string {
  return text.replace(RAW_CHANGE_PATTERN, (match, key: string, oldRaw: string, newRaw: string) => {
    const keyLabel = getChangeKeyLabel(key)
    if (!keyLabel) return match
    const oldValue = parseRawValue(oldRaw)
    const newText = formatChangeValue(parseRawValue(newRaw), keyLabel.unit)
    return oldValue === null
      ? `${keyLabel.label}: ${newText}`
      : `${keyLabel.label}: ${formatChangeValue(oldValue, keyLabel.unit)} → ${newText}`
  })
}

// Một vòng đếm: số đỉnh và phía nào là trong vòng (VISION-FR-018)
function describeOneRing(ring: Record<string, unknown>, points: unknown[]): string {
  return t('Vòng đếm {count} đỉnh, {side}', {
    count: points.length,
    side: ring.into_ring_is_exit ? t('trong vòng là phía ngoài trời') : t('trong vòng là phía trong nhà'),
  })
}

// Vòng đếm sau khi đổi. Backend lưu 2 kiểu: danh sách 0–4 vòng (bản mới, [] là đã xoá và camera dùng lại vòng mặc định)
// hoặc một vòng (mục cũ trước khi camera có nhiều vòng); không có dữ liệu thì không ghi gì
function describeCountingRing(after: unknown): string[] {
  if (after === undefined || after === null) return []
  const rings = Array.isArray(after) ? after : [after]
  if (rings.length === 0) return [t('Xoá vòng đếm, camera dùng lại vòng mặc định')]
  const lines: string[] = []
  for (const item of rings) {
    const ring = asRecord(item)
    if (ring && Array.isArray(ring.points)) lines.push(describeOneRing(ring, ring.points))
  }
  // Nhiều vòng thì đánh số: hai vòng cùng số đỉnh, cùng chiều cho ra cùng một câu, người đọc không phân biệt được
  return lines.length > 1 ? lines.map((line, index) => t('Vòng {number}: {ring}', { number: index + 1, ring: line })) : lines
}

// Đếm phần tử của một danh sách trong lịch đếm (hồ sơ theo mùa, khung tạm); không phải danh sách thì 0
function countItems(schedule: unknown, key: 'profiles' | 'temporary'): number {
  const items = asRecord(schedule)?.[key]
  return Array.isArray(items) ? items.length : 0
}

// Khung mặc định riêng của nhà trong lịch đếm; không có (hoặc dữ liệu lạ) là khung hệ thống
function formatOwnDefaultWindows(schedule: unknown): string {
  const windows = asRecord(asRecord(schedule)?.default_windows)
  const morning = asRecord(windows?.morning)
  const evening = asRecord(windows?.evening)
  const isWindow = (window: Record<string, unknown> | null) => typeof window?.start === 'string' && typeof window?.end === 'string'
  if (!morning || !evening || !isWindow(morning) || !isWindow(evening)) return t('Khung hệ thống')
  return formatDayWindowsInline({
    morning: { start: String(morning.start), end: String(morning.end) },
    evening: { start: String(evening.start), end: String(evening.end) },
  })
}

// Lịch đếm là cấu trúc lồng nhau nên chỉ tóm tắt số hồ sơ theo mùa và khung tạm trước / sau, và khung mặc định của nhà khi đổi
// (VISION-FR-019)
function describeCountingSchedule(before: unknown, after: unknown): string[] {
  const lines = [
    t('Hồ sơ theo mùa: {before} → {after}', { before: countItems(before, 'profiles'), after: countItems(after, 'profiles') }),
    t('Khung tạm: {before} → {after}', { before: countItems(before, 'temporary'), after: countItems(after, 'temporary') }),
  ]
  const defaultBefore = formatOwnDefaultWindows(before)
  const defaultAfter = formatOwnDefaultWindows(after)
  if (defaultBefore !== defaultAfter) {
    lines.push(t('Khung mặc định: {before} → {after}', { before: defaultBefore, after: defaultAfter }))
  }
  return lines
}

// Chi tiết một mục chờ chuyên gia duyệt (EXPERT-FR-010): đọc được cho cả 7 nhóm tham số (BR-22)
export function describeReviewChanges(review: Pick<ParameterReview, 'group' | 'old_values' | 'new_values'>): string[] {
  if (review.group === 'counting_ring') {
    // Mục mới ghi new_values.rings (nhiều vòng), mục cũ ghi new_values.ring (một vòng)
    const newValues = asRecord(review.new_values)
    return describeCountingRing(newValues?.rings ?? newValues?.ring)
  }
  if (review.group === 'counting_schedule') return describeCountingSchedule(review.old_values, review.new_values)
  return describeValueChanges(review.old_values, review.new_values)
}

// Chi tiết một quyết định trong lịch sử hoạt động: chỉ số nào đổi, từ bao nhiêu thành bao nhiêu, đặt lại mặc định hay áp gợi
// ý, ghi chú / lý do — dựng từ metadata backend lưu kèm (before, after, source, note)
export function describeActivityChanges(entry: Pick<ExpertActivityEntry, 'action' | 'metadata'>): string[] {
  const metadata = entry.metadata ?? {}
  const note = typeof metadata.note === 'string' && metadata.note.trim() ? metadata.note.trim() : null
  const lines: string[] = []

  if (metadata.source === 'RESET_TO_DEFAULT') lines.push(t('Đặt lại về mặc định hệ thống'))
  if (metadata.source === 'SUGGESTION_APPROVED') lines.push(t('Áp gợi ý hệ số của hệ thống'))

  if (entry.action === 'COUNTING_RING_UPDATED') {
    lines.push(...describeCountingRing(metadata.after))
  } else {
    lines.push(...describeValueChanges(metadata.before, metadata.after))
  }

  if (note) lines.push(entry.action === 'PROPOSAL_REJECTED' ? t('Lý do: {note}', { note }) : t('Ghi chú: {note}', { note }))
  return lines
}

// Số dòng chi tiết hiện trong danh sách; phần còn lại xem ở bảng chi tiết khi bấm vào dòng
export const PREVIEW_DETAIL_LINES = 2

// Danh sách chỉ hiện vài dòng đầu và thêm dòng "+N dòng khác" để mỗi hàng gọn; đủ hết ở bảng chi tiết
export function getDetailPreview(lines: string[], maxLines: number = PREVIEW_DETAIL_LINES): string[] {
  if (lines.length <= maxLines) return lines
  return [...lines.slice(0, maxLines), t('+{count} dòng khác', { count: lines.length - maxLines })]
}

// Nội dung bảng chi tiết của một dòng ở màn Hoạt động chuyên gia: tiêu đề, trạng thái, các thông tin (tên – giá trị) và
// toàn bộ dòng thay đổi, ghi chú
export interface ActivityDetail {
  title: string
  status?: string
  facts: { label: string; value: string }[]
  lines: string[]
}

// Chữ không rỗng trong metadata (ghi chú, kết luận); khác thì null
function readText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

// Các vòng của một bên trước / sau trong nhật ký vòng đếm: bản mới ghi danh sách, bản cũ ghi một vòng hoặc bọc trong { rings } / { ring }
export function ringRecordsOf(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.map(asRecord).filter((ring): ring is Record<string, unknown> => Array.isArray(ring?.points))
  }
  const record = asRecord(value)
  if (!record) return []
  if ('rings' in record) return ringRecordsOf(record.rings)
  if ('ring' in record) return ringRecordsOf(record.ring)
  return Array.isArray(record.points) ? [record] : []
}

// Số vòng đếm như web: "2 vòng", không có vòng nào là vòng mặc định của camera
export function formatRingCount(value: unknown): string {
  const count = ringRecordsOf(value).length
  return count > 0 ? t('{count} vòng', { count }) : t('Vòng mặc định')
}

// 'YYYY-MM-DD' hoặc 'MM-DD' → 'DD/MM'; khoảng một ngày ghi một ngày
const shortDay = (value: string) => value.slice(-5).split('-').reverse().join('/')
const daySpan = (from: string, to: string) => (from === to ? shortDay(from) : `${shortDay(from)}–${shortDay(to)}`)

// Lịch đếm sau khi sửa, như cột Nội dung của web: từng khung tạm, từng hồ sơ theo mùa kèm khoảng ngày; không có là khung mặc định
function describeScheduleWindows(schedule: unknown): string[] {
  const record = asRecord(schedule)
  const listOf = (key: 'temporary' | 'profiles') => {
    const items = record?.[key]
    return Array.isArray(items) ? items.map(asRecord).filter((item): item is Record<string, unknown> => item !== null) : []
  }
  const text = (value: unknown) => (typeof value === 'string' ? value : '')
  const lines = [
    ...listOf('temporary').map(window => t('Khung tạm {span}', { span: daySpan(text(window.from), text(window.to)) })),
    ...listOf('profiles').map(profile =>
      t('Hồ sơ {name} {span}', { name: text(profile.name), span: daySpan(text(profile.from), text(profile.to)) }),
    ),
  ]
  return lines.length > 0 ? lines : [t('Khung mặc định')]
}

// Nội dung một quyết định, như cột Nội dung của trang Lịch sử quyết định trên web: kiểm chứng cảnh báo ghi kết luận, loại cảnh báo và
// ghi chú; kết luận báo cáo; lịch đếm ghi các khung của lịch mới; vòng đếm ghi số vòng trước → sau rồi từng vòng; các loại khác ghi
// từng chỉ số cũ → mới. Không đọc được gì thì một câu chung, không để trống
export function getDecisionLines(entry: Pick<ExpertActivityEntry, 'action' | 'metadata'>): string[] {
  const metadata = entry.metadata ?? {}
  if (entry.action === 'ALERT_VERDICT_SET') {
    const verdict = getActivityVerdict(metadata)
    const verdictText = verdict === 'CONFIRMED' ? t('Xác nhận sự cố thật') : verdict === 'REJECTED' ? t('Bác bỏ báo động giả') : null
    const typeText = typeof metadata.type === 'string' ? getAlertTypeLabelOrOther(metadata.type) : null
    const note = readText(metadata.note)
    const head = [verdictText, typeText].filter(Boolean).join(' · ')
    return [head || t('Kiểm chứng cảnh báo'), ...(note ? [`"${note}"`] : [])]
  }
  if (entry.action === 'HEALTH_REPORT_CONCLUDED') {
    const text = readText(metadata.text) ?? readText(metadata.conclusion)
    return [text ? t('Kết luận: "{text}"', { text }) : t('Đã cập nhật kết luận chuyên gia')]
  }
  if (entry.action === 'COUNTING_SCHEDULE_UPDATED') return describeScheduleWindows(metadata.after)
  if (entry.action === 'COUNTING_RING_UPDATED') {
    const before = formatRingCount(metadata.before)
    const after = formatRingCount(metadata.after)
    return [t('Vòng đếm: {change}', { change: before === after ? after : `${before} → ${after}` }), ...describeCountingRing(metadata.after)]
  }
  const lines = describeActivityChanges(entry)
  return lines.length > 0 ? lines : [t('Đã cập nhật thông số vận hành của trang trại')]
}

// Người làm một quyết định như cột Người quyết định của web: tên rồi vai trò; chủ trại quyết thay khi farm chưa có chuyên gia (BR-22)
// ghi "thay chuyên gia". Không có tên thì chỉ ghi vai trò
export function getDecisionActorText(entry: Pick<ExpertActivityEntry, 'actor' | 'actor_role'>): string {
  const roleText =
    entry.actor_role === 'FARM_OWNER'
      ? t('{role} · thay chuyên gia', { role: getRoleLabel('FARM_OWNER') })
      : getRoleLabel(entry.actor_role)
  const name = readText(entry.actor?.full_name)
  return name ? `${name} · ${roleText}` : roleText
}

// Bảng chi tiết một quyết định trong lịch sử (EXPERT-FR-009); scopeText là "nhà › Zone" màn đã tra sẵn
export function buildDecisionDetail(
  entry: Pick<ExpertActivityEntry, 'action' | 'metadata' | 'actor' | 'actor_role' | 'created_at'>,
  scopeText: string,
): ActivityDetail {
  return {
    title: getExpertActionLabel(entry.action),
    facts: [
      { label: t('Người làm'), value: getDecisionActorText(entry) },
      { label: t('Lúc'), value: formatDateTime(entry.created_at) },
      { label: t('Nơi'), value: scopeText || '_' },
    ],
    lines: getDecisionLines(entry),
  }
}

// Các dòng của một gợi ý hệ số đã gửi: hệ số đang dùng → gợi ý, rồi lý do từ chối nếu có
export function getProposalLines(
  proposal: Pick<CoefficientProposal, 'current_values' | 'suggested_values' | 'note' | 'predicted' | 'predicted_in_range_pct'>,
): string[] {
  const lines = [...describeValueDiff(proposal.current_values, proposal.suggested_values), ...getProposalImpactLines(proposal)]
  if (!proposal.note) return lines
  return [...lines, t('Lý do: {note}', { note: proposal.note })]
}

// Hiệu quả dự kiến của gợi ý hệ số như web (CoefficientProposalCard): thời gian trong ngưỡng và tần suất phun sương hiện tại → khi áp
// gợi ý; bản ghi cũ chỉ có % trong ngưỡng dự kiến. Không có dự báo thì không có dòng nào
export function getProposalImpactLines(proposal: Pick<CoefficientProposal, 'predicted' | 'predicted_in_range_pct'>): string[] {
  const predicted = proposal.predicted
  const percent = (value: number | undefined) => (value === undefined ? '_' : formatPercentValue(value, 0))
  const lines: string[] = []
  if (predicted?.inRangeSuggested !== undefined) {
    lines.push(
      t('Thời gian trong ngưỡng dự kiến {now} → {next}', { now: percent(predicted.inRangeNow), next: percent(predicted.inRangeSuggested) }),
    )
  }
  if (predicted?.mistingSuggested !== undefined) {
    lines.push(
      t('Tần suất phun sương dự kiến {now} → {next}', { now: percent(predicted.mistingNow), next: percent(predicted.mistingSuggested) }),
    )
  }
  const legacyInRange = predicted?.in_range_pct ?? proposal.predicted_in_range_pct
  if (lines.length === 0 && legacyInRange !== undefined) {
    lines.push(t('Thời gian trong ngưỡng dự kiến {next}', { next: percent(legacyInRange) }))
  }
  return lines
}
