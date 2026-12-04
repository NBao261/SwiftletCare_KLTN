import type {
  ChangeReviewStatus,
  CoefficientProposal,
  ParameterReview,
  ParameterReviewGroup,
  ProposalStatus,
} from '@/types'
import { formatRingCount, getChangeKeyLabel, ringRecordsOf } from '@/utils/account.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

// Màn "Quyết định chuyên gia" của chủ trại, theo hai trang của web: Lịch sử quyết định (EXPERT-FR-009) và Duyệt & đề xuất
// (EXPERT-FR-010, 011). Chữ, trạng thái và cách ghi thay đổi lấy đúng của web (DomainExpertReviewsPage, ParameterReviewCard,
// CoefficientProposalCard, reviewChanges.utils)

// Trạng thái để lọc ở tab Duyệt & đề xuất, cùng thứ tự với web; mặc định là mục còn chờ (trạng thái đầu)
export const REVIEW_STATUSES: readonly ChangeReviewStatus[] = ['PENDING_REVIEW', 'ACCEPTED', 'REVERTED', 'ADJUSTED']
export const PROPOSAL_STATUSES: readonly ProposalStatus[] = ['PROPOSED', 'APPROVED', 'REJECTED', 'SUPERSEDED']

// Nhóm màu của nhãn trạng thái như tone của web: chờ duyệt (warning), đã giữ / đã áp dụng (positive), đã hoàn tác / đã từ chối
// (critical), chuyên gia đã chỉnh / đã bị thay thế (neutral)
export type ReviewStatusTone = 'pending' | 'positive' | 'negative' | 'neutral'

export function getReviewStatusTone(status: ChangeReviewStatus | ProposalStatus): ReviewStatusTone {
  if (status === 'PENDING_REVIEW' || status === 'PROPOSED') return 'pending'
  if (status === 'ACCEPTED' || status === 'APPROVED') return 'positive'
  if (status === 'REVERTED' || status === 'REJECTED') return 'negative'
  return 'neutral'
}

// Tên thẻ của một mục duyệt theo nhóm tham số (theo Zone, nhà hoặc camera), cùng chữ với thẻ của web
const REVIEW_CARD_TITLES: Record<ParameterReviewGroup, string> = {
  thresholds: 'Thay đổi ngưỡng môi trường',
  fuzzy: 'Thay đổi hệ số điều khiển mờ',
  detection: 'Thay đổi tham số phát hiện',
  return_rate_drop: 'Thay đổi mức giảm tỷ lệ chim về',
  health_levels: 'Thay đổi mức chỉ số sức khoẻ',
  counting_schedule: 'Thay đổi lịch đếm chim',
  counting_ring: 'Vẽ lại vòng đếm',
}

// Nhóm lạ (backend thêm nhóm mới) thì ghi chung
export function getReviewCardTitle(group: ParameterReviewGroup): string {
  return t(REVIEW_CARD_TITLES[group] ?? 'Thay đổi tham số')
}

// Tên và id các nhà, Zone đã tải (useZoneDirectory), để ghi nơi thay vì id
export interface PlaceDirectory {
  zoneById: ReadonlyMap<string, { name: string; house_id: string }>
  houseById: ReadonlyMap<string, { name: string }>
}

// Nơi của một quyết định hay mục duyệt như web: "Nhà · Zone", chỉ nhà (tham số theo nhà), nhà kèm camera đếm chim (vòng đếm).
// Không tra được tên (nhà, Zone đã xoá) thì null
export function getPlaceText(
  target: { zoneId?: string | null; houseId?: string | null; isCamera?: boolean },
  directory: PlaceDirectory,
): string | null {
  const zone = target.zoneId ? directory.zoneById.get(target.zoneId) : undefined
  const houseId = target.houseId || zone?.house_id
  const house = houseId ? directory.houseById.get(houseId) : undefined
  if (zone) return [house?.name, zone.name].filter(Boolean).join(' · ')
  if (!house) return null
  return target.isCamera ? `${house.name} · ${t('Camera đếm chim')}` : house.name
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null

// Tên người trên thẻ (người sửa, người gửi, chuyên gia quyết định): backend chỉ trả id thì dùng tên vai trò như web
export function getPersonName(person: unknown, fallback: string): string {
  const name = asRecord(person)?.full_name
  return typeof name === 'string' && name.trim() ? name.trim() : fallback
}

// Một dòng thay đổi trên thẻ: một chỉ số với giá trị cũ → mới, hoặc một câu thêm / bỏ / sửa (khung giờ đếm, vòng đếm)
export type ChangeRow =
  | { kind: 'value'; label: string; before: string; after: string }
  | { kind: 'added' | 'removed' | 'changed'; text: string }

// Giá trị một chỉ số: số kiểu Việt Nam kèm đơn vị, công tắc Bật / Tắt, danh sách "n mục", chưa có thì "_"
function formatValue(value: unknown, unit: string): string {
  if (value === undefined || value === null || value === '') return '_'
  if (typeof value === 'number' && Number.isFinite(value)) return `${formatStoredNumber(value)}${unit}`
  if (typeof value === 'boolean') return value ? t('Bật') : t('Tắt')
  if (Array.isArray(value)) return t('{count} mục', { count: value.length })
  if (typeof value === 'object') return t('đã đổi')
  return String(value)
}

const same = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second)
const textOf = (value: unknown) => (typeof value === 'string' ? value : '')
const recordsOf = (value: unknown) =>
  Array.isArray(value) ? value.map(asRecord).filter((item): item is Record<string, unknown> => item !== null) : []

// 'YYYY-MM-DD' → 'DD/MM/YYYY', 'MM-DD' → 'DD/MM'; khoảng một ngày ghi một ngày
const dayText = (value: string) => value.split('-').reverse().join('/')
const spanText = (from: unknown, to: unknown) =>
  textOf(from) === textOf(to) ? dayText(textOf(from)) : `${dayText(textOf(from))}–${dayText(textOf(to))}`

// Giờ một phiên "05:00–07:00"; thiếu giờ thì rỗng
function hoursText(window: unknown): string {
  const record = asRecord(window)
  const start = textOf(record?.start)
  const end = textOf(record?.end)
  return start && end ? `${start}–${end}` : ''
}

// Khung sáng, chiều của một ngày; thiếu giờ là khung hệ thống
function windowsText(windows: unknown): string {
  const record = asRecord(windows)
  const morning = hoursText(record?.morning)
  const evening = hoursText(record?.evening)
  if (!morning || !evening) return t('Khung hệ thống')
  return t('Sáng {morning}, chiều {evening}', { morning, evening })
}

// Chỉ ghi phần khác nhau giữa hai bản của một hồ sơ hay khung tạm: ngày, giờ sáng, giờ chiều
function scheduleDifferences(old: Record<string, unknown>, next: Record<string, unknown>): string {
  const parts: string[] = []
  if (old.from !== next.from || old.to !== next.to) {
    parts.push(t('Ngày {before} → {after}', { before: spanText(old.from, old.to), after: spanText(next.from, next.to) }))
  }
  if (!same(old.morning, next.morning)) {
    parts.push(t('Sáng {before} → {after}', { before: hoursText(old.morning), after: hoursText(next.morning) }))
  }
  if (!same(old.evening, next.evening)) {
    parts.push(t('Chiều {before} → {after}', { before: hoursText(old.evening), after: hoursText(next.evening) }))
  }
  return parts.join('; ')
}

interface DiffTexts {
  added: (item: Record<string, unknown>) => string
  removed: (item: Record<string, unknown>) => string
  changed: (old: Record<string, unknown>, next: Record<string, unknown>) => string
}

// So hai danh sách theo khoá: có ở bản mới mà không có ở bản cũ là thêm, ngược lại là bỏ, có ở cả hai nhưng khác là sửa
function diffByKey(
  before: Record<string, unknown>[],
  after: Record<string, unknown>[],
  keyOf: (item: Record<string, unknown>) => string,
  texts: DiffTexts,
): ChangeRow[] {
  const beforeByKey = new Map(before.map(item => [keyOf(item), item]))
  const afterKeys = new Set(after.map(keyOf))
  const rows: ChangeRow[] = []
  for (const item of after) {
    const old = beforeByKey.get(keyOf(item))
    if (!old) rows.push({ kind: 'added', text: texts.added(item) })
    else if (!same(old, item)) rows.push({ kind: 'changed', text: texts.changed(old, item) })
  }
  for (const item of before) if (!afterKeys.has(keyOf(item))) rows.push({ kind: 'removed', text: texts.removed(item) })
  return rows
}

const pointCount = (ring: Record<string, unknown>) => (Array.isArray(ring.points) ? ring.points.length : 0)
const directionText = (ring: Record<string, unknown>) =>
  ring.into_ring_is_exit ? t('Chim bay vào vòng là chim ra khỏi tổ') : t('Chim bay vào vòng là chim về tổ')

// Vòng cũ và mới cùng số thứ tự: đổi số điểm, vị trí các điểm hoặc hướng
function ringChange(old: Record<string, unknown>, next: Record<string, unknown>): string {
  const parts: string[] = []
  if (pointCount(old) !== pointCount(next)) {
    parts.push(t('{before} → {after} điểm', { before: pointCount(old), after: pointCount(next) }))
  } else if (!same(old.points, next.points)) {
    parts.push(t('Đổi vị trí các điểm'))
  }
  if (Boolean(old.into_ring_is_exit) !== Boolean(next.into_ring_is_exit)) {
    parts.push(`${directionText(old)} → ${directionText(next)}`)
  }
  return parts.join('; ')
}

// Thay đổi của khoá lồng nhau (lịch đếm, vòng đếm) như thẻ duyệt của web; null khi khoá không thuộc nhóm đó
function describeStructuredChange(key: string, before: unknown, after: unknown): ChangeRow[] | null {
  if (key === 'profiles') {
    return diffByKey(recordsOf(before), recordsOf(after), profile => textOf(profile.name), {
      added: profile =>
        t('Thêm hồ sơ {name} ({span}): {windows}', {
          name: textOf(profile.name),
          span: spanText(profile.from, profile.to),
          windows: windowsText(profile),
        }),
      removed: profile =>
        t('Bỏ hồ sơ {name} ({span}): {windows}', {
          name: textOf(profile.name),
          span: spanText(profile.from, profile.to),
          windows: windowsText(profile),
        }),
      changed: (old, next) => t('Sửa hồ sơ {name}: {change}', { name: textOf(next.name), change: scheduleDifferences(old, next) }),
    })
  }
  if (key === 'temporary') {
    return diffByKey(recordsOf(before), recordsOf(after), window => textOf(window.from), {
      added: window => t('Thêm khung tạm {span}: {windows}', { span: spanText(window.from, window.to), windows: windowsText(window) }),
      removed: window => t('Bỏ khung tạm {span}: {windows}', { span: spanText(window.from, window.to), windows: windowsText(window) }),
      changed: (old, next) =>
        t('Sửa khung tạm {span}: {change}', { span: spanText(old.from, old.to), change: scheduleDifferences(old, next) }),
    })
  }
  if (key === 'default_windows') {
    return [
      {
        kind: 'changed',
        text: t('Khung mặc định của nhà: {before} → {after}', { before: windowsText(before), after: windowsText(after) }),
      },
    ]
  }
  if (key === 'ring' || key === 'rings') {
    const old = ringRecordsOf(before)
    const next = ringRecordsOf(after)
    const rows: ChangeRow[] = []
    next.forEach((ring, index) => {
      const oldRing = old[index]
      if (!oldRing) {
        rows.push({
          kind: 'added',
          text: t('Thêm vòng {number}: {points} điểm, {direction}', {
            number: index + 1,
            points: pointCount(ring),
            direction: directionText(ring),
          }),
        })
      } else if (!same(oldRing, ring)) {
        rows.push({ kind: 'changed', text: t('Sửa vòng {number}: {change}', { number: index + 1, change: ringChange(oldRing, ring) }) })
      }
    })
    old.forEach((ring, index) => {
      if (!next[index]) {
        rows.push({ kind: 'removed', text: t('Bỏ vòng {number}: {points} điểm', { number: index + 1, points: pointCount(ring) }) })
      }
    })
    return rows
  }
  return null
}

// Tên chỉ số của khoá lồng nhau khi không tách được từng thay đổi
const STRUCTURED_KEY_LABELS: Record<string, string> = {
  profiles: 'Hồ sơ theo mùa',
  temporary: 'Khung tạm',
  default_windows: 'Khung mặc định của nhà',
  ring: 'Vòng đếm',
  rings: 'Vòng đếm',
}

// Một chỉ số cũ → mới; khoá chưa có tên ghi "Tham số khác" như web, không hiện mã trường thô
function valueRow(key: string, before: unknown, after: unknown): ChangeRow {
  if (key === 'ring' || key === 'rings') {
    return { kind: 'value', label: t('Vòng đếm'), before: formatRingCount(before), after: formatRingCount(after) }
  }
  if (key === 'default_windows') {
    return { kind: 'value', label: t('Khung mặc định của nhà'), before: windowsText(before), after: windowsText(after) }
  }
  const keyLabel = getChangeKeyLabel(key)
  const label = keyLabel?.label ?? t(STRUCTURED_KEY_LABELS[key] ?? 'Tham số khác')
  const unit = keyLabel?.unit ?? ''
  return { kind: 'value', label, before: formatValue(before, unit), after: formatValue(after, unit) }
}

// Các dòng thay đổi của một mục duyệt như thẻ của web: mọi khoá khác nhau giữa old_values và new_values (khoá chỉ còn ở bản cũ cũng
// tính); lịch đếm và vòng đếm ghi từng thay đổi cụ thể. Rỗng là đã quay về giá trị cũ
export function getReviewChangeRows(review: Pick<ParameterReview, 'old_values' | 'new_values'>): ChangeRow[] {
  const oldValues = review.old_values ?? {}
  const newValues = review.new_values ?? {}
  const keys = [...new Set([...Object.keys(oldValues), ...Object.keys(newValues)])]
  return keys
    .filter(key => !same(oldValues[key], newValues[key]))
    .flatMap(key => {
      const structured = describeStructuredChange(key, oldValues[key], newValues[key])
      return structured && structured.length > 0 ? structured : [valueRow(key, oldValues[key], newValues[key])]
    })
}

// Các hệ số của một đề xuất như thẻ của web: hệ số đang dùng → đề xuất, đủ mọi hệ số được đề xuất
export function getProposalChangeRows(proposal: Pick<CoefficientProposal, 'current_values' | 'suggested_values'>): ChangeRow[] {
  const suggested = proposal.suggested_values ?? {}
  return Object.keys(suggested).map(key => valueRow(key, proposal.current_values?.[key], suggested[key]))
}
