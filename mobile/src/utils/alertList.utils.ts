import type { Alert, AlertSeverity, AlertType, VerdictStat } from '@/types'
import { getLevelSeverity, getSeverityLevel, type SeverityLevel } from '@/utils/severity.utils'

// Ba loại cảnh báo suy luận cần chuyên gia phán quyết — khớp INFERRED_ALERT_TYPES của backend (alert.service.ts). "Sắp vượt ngưỡng"
// (FORECAST_BREACH) không còn ở đây từ G-41: số đo quyết, tự đóng với metadata.outcome (ALERT-FR-011)
export const INFERRED_ALERT_TYPES: readonly AlertType[] = ['NOISE_ANOMALY', 'SENSOR_ANOMALY', 'LOW_RETURN_RATE']

// Cảnh báo về thiết bị — khớp DEVICE_ALERT_TYPES ở backend (alert.service.ts), loại Administrator được xem ở console thiết bị
export const DEVICE_ALERT_TYPES: readonly AlertType[] = [
  'NODE_OFFLINE',
  'EDGE_AI_DEGRADED',
  'SENSOR_FAULT',
  'RS485_BUS_FAILURE',
  'UNEXPECTED_RESTART',
  'SPEAKER_FAILURE',
  'MISTING_INEFFECTIVE',
  'ACTUATOR_FAULT',
  'CONFIG_MISMATCH',
  'MAINTENANCE_DUE',
]

const SEVERITY_RANK: Record<AlertSeverity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }

// Nhắc lại cảnh báo chưa ai xác nhận (ALERT-FR-015): CRITICAL/HIGH sau 15 phút, NODE_OFFLINE sau 1 giờ —
// khớp RENOTIFY_AFTER_MS, NODE_OFFLINE_RENOTIFY_AFTER_MS của backend
const RENOTIFY_AFTER_MS = 15 * 60 * 1000
const NODE_OFFLINE_RENOTIFY_AFTER_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000

// 'any': mọi cảnh báo suy luận, đã kết luận hay chưa (GET /alerts?verdict=any) — chip nhanh "Cảnh báo suy luận" của chuyên gia
export type VerdictFilter = 'any' | 'pending' | 'confirmed' | 'rejected'

export function isInferredAlert(alert: Pick<Alert, 'type'>): boolean {
  return INFERRED_ALERT_TYPES.includes(alert.type)
}

// Cảnh báo đã xử lý với chuyên gia (user, 03/12/2026): cảnh báo suy luận đã có kết luận; loại khác (thiết bị, vượt ngưỡng — chuyên gia
// chỉ xem) không còn "Chờ xác nhận": đã có người xác nhận, đã hết hoặc bị bác bỏ. Đã xử lý thì hàng xám mờ, nằm ở mục "Đã xử lý" (lịch sử)
// của tab Tất cả và không hiện ở màn nhà
export function isAlertHandled(alert: Pick<Alert, 'type' | 'status' | 'expert_verdict'>): boolean {
  if (isInferredAlert(alert)) return Boolean(alert.expert_verdict)
  return alert.status !== 'ACTIVE'
}

// Chia danh sách đã tải thành còn hoạt động (trước) và đã xử lý (sau), giữ thứ tự backend trả trong mỗi phần
export function splitHandledAlerts<T extends Pick<Alert, 'type' | 'status' | 'expert_verdict'>>(
  alerts: readonly T[],
): { active: T[]; handled: T[] } {
  const active: T[] = []
  const handled: T[] = []
  for (const alert of alerts) (isAlertHandled(alert) ? handled : active).push(alert)
  return { active, handled }
}

// Phán quyết chỉ có nghĩa với loại suy luận: đang lọc một loại khác thì bỏ lọc phán quyết — backend trả 400 cho cặp đó
// (listAlerts), và chuyên gia mặc định lọc "Chờ quyết định" nên chọn loại nào cũng gặp
export function resolveVerdictFilter(type: AlertType | null, verdict: VerdictFilter | null): VerdictFilter | null {
  return type && !isInferredAlert({ type }) ? null : verdict
}

// Người dùng vừa chọn một phán quyết (Chờ duyệt, Đã xác nhận, Đã bác bỏ) trong lúc đang lọc một loại không suy luận: phải bỏ loại đó
// trước, không thì resolveVerdictFilter bỏ phán quyết và danh sách không đổi mà không báo gì (review PR, 07/12/2026)
export function shouldClearTypeForVerdict(type: AlertType | null, verdict: VerdictFilter | null): boolean {
  return verdict !== null && verdict !== 'any' && type !== null && !isInferredAlert({ type })
}

// Mốc thời gian gần nhất của cảnh báo: lần lặp gần nhất, chưa lặp thì lúc tạo
function getLatestTime(alert: Alert): string {
  return alert.last_seen_at ?? alert.created_at
}

// Thứ tự danh sách (đặc tả §2.5): mức nặng trước → chưa xác nhận trước đã xác nhận → mới nhất trước
export function sortAlerts(alerts: Alert[]): Alert[] {
  return [...alerts].sort((first, second) => {
    const bySeverity = SEVERITY_RANK[second.severity] - SEVERITY_RANK[first.severity]
    if (bySeverity !== 0) return bySeverity
    const byStatus = Number(second.status === 'ACTIVE') - Number(first.status === 'ACTIVE')
    if (byStatus !== 0) return byStatus
    return getLatestTime(second).localeCompare(getLatestTime(first))
  })
}

// Bỏ cảnh báo trùng id khi ghép nhiều trang: backend chỉ sắp theo created_at nên các bản ghi cùng giờ tạo có thể nằm ở
// hai trang, và một cảnh báo đổi trạng thái giữa hai lần tải trang cũng có thể xuất hiện hai lần — trùng thì đếm sai
export function uniqueById(alerts: Alert[]): Alert[] {
  const seen = new Set<string>()
  return alerts.filter(alert => {
    if (seen.has(alert._id)) return false
    seen.add(alert._id)
    return true
  })
}

// Bộ đếm rỗng của 4 cấp
function emptyLevelCounts(): Record<SeverityLevel, number> {
  return { P1: 0, P2: 0, P3: 0, P4: 0 }
}

export type RenotifyState = { kind: 'countdown'; minutes: number } | { kind: 'sent' }

// Hàng cảnh báo hiện "Nhắc lại sau X phút" hoặc "Đã nhắc lại" (ALERT-FR-015); cảnh báo không được nhắc thì null
export function getRenotifyState(alert: Alert, now: number): RenotifyState | null {
  if (alert.status !== 'ACTIVE') return null
  const delay =
    alert.type === 'NODE_OFFLINE'
      ? NODE_OFFLINE_RENOTIFY_AFTER_MS
      : alert.severity === 'CRITICAL' || alert.severity === 'HIGH'
        ? RENOTIFY_AFTER_MS
        : null
  if (delay === null) return null
  if (alert.renotified_at) return { kind: 'sent' }
  const remaining = Date.parse(alert.created_at) + delay - now
  return { kind: 'countdown', minutes: Math.max(0, Math.ceil(remaining / MINUTE_MS)) }
}

// ── Danh sách cảnh báo phân trang ở server (khi không lọc theo nhà) ─────────────────────────────────────────────────────

// Trạng thái của hai phần tab Cảnh báo, theo thứ tự hiện: chưa xác nhận trước đã xác nhận; đã hết trước bị bác bỏ
// Các loại trong bảng lọc "Loại cảnh báo" của tab Cảnh báo, theo thứ tự hiện
export const FILTERABLE_ALERT_TYPES: readonly AlertType[] = [
  'RS485_BUS_FAILURE',
  'UNEXPECTED_RESTART',
  'SPEAKER_FAILURE',
  'NODE_OFFLINE',
  'ACTUATOR_FAULT',
  'THRESHOLD_BREACH',
  'CONFIG_MISMATCH',
  'NOISE_ANOMALY',
  'SENSOR_FAULT',
  'SENSOR_ANOMALY',
  'MISTING_INEFFECTIVE',
  'EDGE_AI_DEGRADED',
  'LOW_RETURN_RATE',
  'FORECAST_BREACH',
  'MAINTENANCE_DUE',
]

// Các lựa chọn phán quyết của bảng lọc, theo thứ tự hiện
export const VERDICT_FILTERS: readonly VerdictFilter[] = ['any', 'pending', 'confirmed', 'rejected']

export const ACTIVE_ALERT_STATUSES: readonly Alert['status'][] = ['ACTIVE', 'ACKNOWLEDGED']
export const CLOSED_ALERT_STATUSES: readonly Alert['status'][] = ['RESOLVED', 'DISMISSED']

export const ALERT_SEVERITIES: readonly AlertSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']

// Tab trạng thái như web: chưa xử lý (chờ xác nhận và đã xác nhận, mặc định), từng trạng thái, hoặc tất cả
export type AlertStatusTab = 'open' | 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED' | 'all'

// Thứ tự tab: việc cần làm trước, trạng thái đã đóng sau
export const ALERT_STATUS_TABS: readonly AlertStatusTab[] = ['open', 'ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED', 'all']

// Các trạng thái của một tab, theo thứ tự tải (chờ xác nhận trước)
export function getAlertTabStatuses(tab: AlertStatusTab): readonly Alert['status'][] {
  if (tab === 'open') return ACTIVE_ALERT_STATUSES
  if (tab === 'all') return [...ACTIVE_ALERT_STATUSES, ...CLOSED_ALERT_STATUSES]
  return [tab]
}

// Tab đã nhớ; bản cũ lưu 'active' / 'resolved' (hai phần Đang hiệu lực / Đã đóng) thì đổi sang tab gần nhất, giá trị lạ về mặc định
export function parseAlertStatusTab(value: unknown): AlertStatusTab {
  if (value === 'resolved') return 'RESOLVED'
  return ALERT_STATUS_TABS.find(tab => tab === value) ?? 'open'
}

// Tab có cảnh báo còn hiệu lực (cần tải lại định kỳ vì không có sự kiện socket khi cảnh báo đổi trạng thái)
export function isLiveAlertTab(tab: AlertStatusTab): boolean {
  return tab === 'open' || tab === 'ACTIVE' || tab === 'ACKNOWLEDGED' || tab === 'all'
}

// Bộ lọc backend GET /alerts nhận được: farm, nhà (cảnh báo cả nhà và của các tầng trong nhà), tầng, loại, phán quyết
export interface ServerAlertFilter {
  // null: mọi farm người dùng được xem
  farmId: string | null
  // null: mọi nhà của farm
  houseId: string | null
  zoneId: string | null
  type: AlertType | null
  verdict: VerdictFilter | null
}

// Một mắt của chuỗi trang: một trạng thái và (khi đang lọc cấp) một mức backend — backend chỉ nhận một giá trị mỗi tham số
export interface AlertChainLink {
  status: Alert['status']
  severity: AlertSeverity | null
}

// Chuỗi trang theo thứ tự hiện: từng trạng thái, lọc theo mức backend của cấp đang chọn (không lọc thì mọi mức một lượt)
export function buildAlertChain(statuses: readonly Alert['status'][], level: SeverityLevel | null): AlertChainLink[] {
  const severity = level ? getLevelSeverity(level) : null
  return statuses.map(status => ({ status, severity }))
}

// Tham số GET /alerts của một mắt
export function toAlertQueryParams(
  filter: ServerAlertFilter,
  link: AlertChainLink,
  page: number,
  limit: number,
): Record<string, string> {
  return {
    ...(filter.farmId ? { farmId: filter.farmId } : {}),
    // Tầng đã nằm trong nhà: lọc tầng thì không cần gửi nhà
    ...(filter.houseId && !filter.zoneId ? { houseId: filter.houseId } : {}),
    ...(filter.zoneId ? { zoneId: filter.zoneId } : {}),
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.verdict ? { verdict: filter.verdict } : {}),
    status: link.status,
    ...(link.severity ? { severity: link.severity } : {}),
    page: String(page),
    limit: String(limit),
  }
}

// Vị trí trang trong chuỗi: mắt thứ mấy, trang thứ mấy của mắt đó
export interface AlertChainPageParam {
  link: number
  page: number
}

export interface AlertChainPage {
  // Mắt và trang được tải sau cùng trong lần này (một lần có thể đi qua nhiều mắt để lấp đầy trang)
  link: number
  page: number
  // Cảnh báo của lần tải, theo thứ tự mắt
  items: Alert[]
  // meta.total của mắt sau cùng
  total: number
  // Mắt sau cùng còn trang chưa tải
  hasMoreInLink: boolean
}

// Tải một trang của chuỗi. Mắt hết dữ liệu mà trang chưa đủ pageSize thì lấy tiếp trang 1 của mắt sau trong cùng lần tải:
// "Đang hiệu lực" là chuỗi ACTIVE rồi ACKNOWLEDGED, nên nếu dừng ở mắt ACTIVE thì cảnh báo vừa xác nhận (sang ACKNOWLEDGED)
// biến khỏi danh sách cho tới khi cuộn hết hoặc bấm "Xem thêm". Mắt rỗng cũng đi tiếp như vậy, nên danh sách rỗng không hiện
// "Mọi thứ đang ổn" trong khi các mắt sau còn cảnh báo
export async function fetchAlertChainPage(
  chain: readonly AlertChainLink[],
  pageParam: AlertChainPageParam,
  pageSize: number,
  fetchLinkPage: (link: AlertChainLink, page: number) => Promise<{ items: Alert[]; total: number }>,
): Promise<AlertChainPage> {
  const items: Alert[] = []
  let { link, page } = pageParam
  for (;;) {
    const chainLink = chain[link]
    if (!chainLink) return { link, page, items, total: 0, hasMoreInLink: false }
    const result = await fetchLinkPage(chainLink, page)
    items.push(...result.items)
    const loadedInLink = (page - 1) * pageSize + result.items.length
    const hasMoreInLink = result.items.length > 0 && loadedInLink < result.total
    const isLastLink = link + 1 >= chain.length
    if (hasMoreInLink || isLastLink || items.length >= pageSize) {
      return { link, page, items, total: result.total, hasMoreInLink }
    }
    link += 1
    page = 1
  }
}

// Trang kế tiếp: mắt sau cùng còn thì trang sau của nó, hết thì trang 1 của mắt sau; hết chuỗi thì undefined
export function getNextAlertChainPage(chainLength: number, pages: readonly AlertChainPage[]): AlertChainPageParam | undefined {
  const lastPage = pages[pages.length - 1]
  if (!lastPage) return { link: 0, page: 1 }
  if (lastPage.hasMoreInLink) return { link: lastPage.link, page: lastPage.page + 1 }
  return lastPage.link + 1 < chainLength ? { link: lastPage.link + 1, page: 1 } : undefined
}

// Số cảnh báo theo cấp từ meta.total của từng mức backend
export function sumLevelCounts(totals: Readonly<Record<AlertSeverity, number>>): Record<SeverityLevel, number> {
  const counts = emptyLevelCounts()
  for (const severity of ALERT_SEVERITIES) counts[getSeverityLevel(severity)] += totals[severity]
  return counts
}

// ── Trang kiểm chứng của chuyên gia (tab Cảnh báo, như "Kiểm chứng cảnh báo" của web) ───────────────────────────────

// Thứ tự tab kết luận như web (TAB_ORDER): việc của chuyên gia đứng đầu, "Tất cả" cuối; tab mở sẵn vẫn là "Tất cả" (user, 02/12/2026:
// chuyên gia mặc định không lọc)
export const VERDICT_TABS: readonly VerdictFilter[] = ['pending', 'confirmed', 'rejected', 'any']

// Phạm vi và bộ lọc của danh sách kiểm chứng: Zone thắng nhà, nhà thắng farm; farmId null là mọi farm
export interface VerdictListFilter {
  farmId: string | null
  houseId: string | null
  zoneId: string | null
  type: AlertType | null
  level: SeverityLevel | null
}

// Tham số GET /alerts của một trang danh sách cảnh báo của chuyên gia, mọi trạng thái. Tab "Tất cả" không gửi verdict nên có mọi
// loại cảnh báo — cả cảnh báo thiết bị, chuyên gia được xem theo Report 3 §2.4 (user, 03/12/2026); tab theo kết luận gửi verdict nên
// chỉ có cảnh báo suy luận
export function toVerdictQueryParams(
  filter: VerdictListFilter,
  verdict: VerdictFilter,
  page: number,
  limit: number,
): Record<string, string> {
  const place: Record<string, string> = filter.zoneId
    ? { zoneId: filter.zoneId }
    : filter.houseId
      ? { houseId: filter.houseId }
      : filter.farmId
        ? { farmId: filter.farmId }
        : {}
  return {
    ...place,
    ...(verdict === 'any' ? {} : { verdict }),
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.level ? { severity: getLevelSeverity(filter.level) } : {}),
    page: String(page),
    limit: String(limit),
  }
}

// Tỷ lệ xác nhận đúng theo loại, chỉ loại đã có kết luận (như buildVerdictStatsSummary của web)
export function summarizeVerdictRates(stats: readonly VerdictStat[]): { type: AlertType; percent: number }[] {
  return stats
    .filter(stat => stat.confirmed + stat.rejected > 0)
    .map(stat => ({
      type: stat.type,
      percent: stat.confirmedPct ?? Math.round((stat.confirmed / (stat.confirmed + stat.rejected)) * 100),
    }))
}

// Một dòng của mục Cảnh báo ở chuông: tiêu đề nhóm, khung "không có gì chờ xử lý" hoặc một cảnh báo
export type BellAlertRow =
  | { kind: 'header'; key: string; group: 'pending' | 'acknowledged' }
  | { kind: 'allClear'; key: string }
  | { kind: 'alert'; key: string; alert: Alert }

// Chia danh sách (ACTIVE rồi ACKNOWLEDGED) thành hai nhóm: tiêu đề "Chưa xác nhận" luôn ở đầu (cùng hàng với nút "Xem tất cả"),
// nhóm rỗng thì hiện khung "không có gì chờ xử lý"; có cảnh báo đã xác nhận thì thêm tiêu đề "Đã xác nhận" và nhóm đó ở dưới.
// Một lượt qua danh sách
export function buildBellAlertRows(alerts: readonly Alert[]): BellAlertRow[] {
  const pending: BellAlertRow[] = []
  const acknowledged: BellAlertRow[] = []
  for (const alert of alerts) {
    const row: BellAlertRow = { kind: 'alert', key: alert._id, alert }
    if (alert.status === 'ACTIVE') pending.push(row)
    else acknowledged.push(row)
  }
  const rows: BellAlertRow[] = [
    { kind: 'header', key: 'header-pending', group: 'pending' },
    ...(pending.length > 0 ? pending : [{ kind: 'allClear', key: 'all-clear' } as const]),
  ]
  if (acknowledged.length === 0) return rows
  return [...rows, { kind: 'header', key: 'header-acknowledged', group: 'acknowledged' }, ...acknowledged]
}

// Phạm vi và bộ lọc của màn Kiểm chứng cảnh báo: farm, nhà (gồm các tầng), tầng; verdict 'any' = mọi cảnh báo suy luận
export interface InferredAlertFilter {
  farmId?: string
  houseId?: string
  zoneId?: string
  verdict: 'any' | VerdictFilter
  type?: AlertType
  severity?: AlertSeverity
}

// Tham số GET /alerts của danh sách kiểm chứng: chỉ gửi bộ lọc đang dùng; tầng đã nằm trong nhà nên lọc tầng thì không gửi nhà
export function toInferredAlertParams(filter: InferredAlertFilter, page: number, limit: number): Record<string, string> {
  return {
    ...(filter.farmId ? { farmId: filter.farmId } : {}),
    ...(filter.houseId && !filter.zoneId ? { houseId: filter.houseId } : {}),
    ...(filter.zoneId ? { zoneId: filter.zoneId } : {}),
    verdict: filter.verdict,
    ...(filter.type ? { type: filter.type } : {}),
    ...(filter.severity ? { severity: filter.severity } : {}),
    page: String(page),
    limit: String(limit),
  }
}

// Tỷ lệ chuyên gia xác nhận là sự cố thật theo loại, như web: "Tiếng ồn bất thường 60% • Cảm biến bất thường 25%"; loại chưa có
// kết luận nào bỏ qua; chưa có kết luận nào thì chuỗi rỗng
export function buildVerdictStatsSummary(
  stats: readonly { type: AlertType; confirmed: number; rejected: number; confirmedPct: number | null }[],
  getLabel: (type: AlertType) => string,
): string {
  return stats
    .filter(stat => stat.confirmed + stat.rejected > 0)
    .map(stat => {
      const percent = stat.confirmedPct ?? Math.round((stat.confirmed / (stat.confirmed + stat.rejected)) * 100)
      return `${getLabel(stat.type)} ${percent}%`
    })
    .join(' • ')
}
