import type { QueryClient } from '@tanstack/react-query'
import { parseISO } from 'date-fns'
import type { AppColors } from '@/constants/theme'
import type {
  HealthDayStatus,
  HealthIndicatorLevel,
  HealthRatingValue,
  HealthReason,
  HealthSource,
  HouseHealthDay,
  MyRatingState,
} from '@/types'
import { formatDayMonth, getVietnamDate } from '@/utils/date.utils'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

// Người chấm chấm được tới hết 7 ngày sau ngày đó (Report 3 §4.5, rating_deadline)
const RATING_WINDOW_DAYS = 7
// 4 nguồn theo thứ tự hiển thị (BR-28)
export const HEALTH_SOURCES: readonly HealthSource[] = ['environment', 'air', 'flock', 'noise']
// 3 mức người chấm chọn, nhẹ đến nặng
export const HEALTH_RATINGS: readonly HealthRatingValue[] = ['GOOD', 'WATCH', 'ACTION']
// Nhóm quan sát tại nhà yến (BR-37), cùng câu với web (frontend/src/constants/health.i18n.ts rate.guide.*)
export const OBSERVATION_GUIDE: readonly { title: string; text: string; isSevere?: boolean }[] = [
  {
    title: 'Đàn chim',
    text: 'chim về lúc chiều tối (17:00–19:00) như mọi ngày, ít hơn, hay ít hẳn hoặc về muộn; chim ra buổi sáng như thường',
  },
  {
    title: 'Môi trường',
    text: 'trong nhà ẩm mát, hay khô, nóng, ngột ngạt; tường đọng nước; tổ khô, nứt hoặc ngả vàng',
  },
  { title: 'Không khí', text: 'mùi phân bình thường, nồng, hay cay mắt' },
  { title: 'Xáo trộn', text: 'chim bay hoảng hoặc kêu báo động; chuột, thạch sùng, rắn; tiếng ồn lớn bên ngoài' },
  { title: 'Thiết bị', text: 'phun sương, quạt, bồn nước chạy bình thường' },
  { title: 'Dấu hiệu nặng', text: 'chim chết, chim non rơi, nhiều tổ rơi', isSevere: true },
]
const STATUS_LABELS: Record<HealthDayStatus, string> = {
  GOOD: 'Tốt',
  WATCH: 'Cần theo dõi',
  ACTION: 'Cần xử lý',
  INSUFFICIENT_DATA: 'Không đủ dữ liệu',
}
// Định nghĩa 3 mức khi chấm (BR-37), cùng web statusHint.*
const RATING_HINTS: Record<HealthRatingValue, string> = {
  GOOD: 'Không thấy gì bất thường',
  WATCH: 'Có một dấu hiệu nhẹ',
  ACTION: 'Chim về ít hẳn kèm dấu hiệu khác, hoặc có dấu hiệu nặng',
}
const RATING_STATE_LABELS: Record<MyRatingState, string> = {
  PENDING: 'Chưa đánh giá',
  RATED: 'Đã đánh giá',
  SKIPPED: 'Đã bỏ qua',
  EXPIRED: 'Hết hạn đánh giá',
}
const SOURCE_LABELS: Record<HealthSource, string> = {
  environment: 'Môi trường',
  air: 'Không khí',
  flock: 'Đàn chim',
  noise: 'Tiếng ồn',
}
const LEVEL_LABELS: Record<HealthIndicatorLevel, string> = {
  NORMAL: 'Bình thường',
  SLIGHT: 'Lệch nhẹ',
  CLEAR: 'Lệch rõ',
}
// Nhãn trạng thái ngày (BR-29), cũng là nhãn mức người chấm chọn
export function getHealthStatusLabel(status: HealthDayStatus): string {
  return t(STATUS_LABELS[status])
}
export function getHealthRatingHint(rating: HealthRatingValue): string {
  return t(RATING_HINTS[rating])
}
export function getRatingStateLabel(state: MyRatingState): string {
  return t(RATING_STATE_LABELS[state])
}
export function getHealthSourceLabel(source: HealthSource): string {
  return t(SOURCE_LABELS[source])
}
// Mức của một chỉ số; null là nguồn không đủ dữ liệu nên không xét
export function getIndicatorLevelLabel(level: HealthIndicatorLevel | null): string {
  return level ? t(LEVEL_LABELS[level]) : t('Không xét')
}
// Giá trị chỉ số kèm đơn vị theo nguồn; thiếu thì "_"
export function formatIndicatorValue(source: HealthSource, value: number | null): string {
  if (value === null) return '_'
  const formatted = formatReasonNumber(value)
  if (source === 'air') return t('{value} giờ', { value: formatted })
  if (source === 'noise') return t('{value} đợt', { value: formatted })
  return `${formatted} %`
}
// Màu huy hiệu trạng thái, chỉ từ token có sẵn: Tốt xanh lá nhà ổn, Cần theo dõi / Cần xử lý theo 2 mức cam của cảnh báo,
// Không đủ dữ liệu xám
export function getHealthStatusColors(status: HealthDayStatus, palette: AppColors['light']) {
  const colors = {
    GOOD: { background: palette.houseHealthy, text: palette.onInverse },
    WATCH: { background: palette.severityP2, text: palette.severityP2Text },
    ACTION: { background: palette.severityP1, text: palette.severityP1Text },
    INSUFFICIENT_DATA: { background: palette.severityP3, text: palette.severityP3Text },
  }
  return colors[status]
}
// Số trong câu lý do: số nguyên giữ nguyên, số lẻ 1 chữ số thập phân, dấu thập phân theo ngôn ngữ
function formatReasonNumber(value: number): string {
  return formatDecimal(value, Number.isInteger(value) ? 0 : 1)
}
const numberOf = (value: unknown): string => (typeof value === 'number' ? formatReasonNumber(value) : '')
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '')
// Câu của một lý do trạng thái ngày (schema HealthReason: mã + số liệu), cùng câu với web
export function formatHealthReason(reason: HealthReason): string {
  const values = reason.values ?? {}
  const level = reason.level ? getIndicatorLevelLabel(reason.level).toLowerCase() : ''
  switch (reason.code) {
    case 'MISSING_DATA': {
      if (reason.source === 'flock') {
        if (values.missing === 'MORNING') return t('Thiếu dữ liệu đàn chim: thiếu phiên sáng')
        if (values.missing === 'EVENING') return t('Thiếu dữ liệu đàn chim: thiếu phiên chiều')
        if (values.missing === 'NO_DEPARTURES') return t('Thiếu dữ liệu đàn chim: phiên sáng không có chim ra')
        if (values.missing === 'NO_ARRIVALS') return t('Thiếu dữ liệu đàn chim: phiên chiều không có chim về')
        if (values.missing === 'NO_CAMERA') return t('Thiếu dữ liệu đàn chim: nhà chưa có camera đếm chim')
        if (values.missing === 'INCOMPLETE') {
          return t('Thiếu dữ liệu đàn chim: phiên đếm không đầy đủ vì camera đếm chim mất kết nối')
        }
        // Giá trị backend thêm sau mà app chưa biết: câu chung như web, không đoán là thiếu phiên sáng
        return t('Thiếu dữ liệu đàn chim')
      }
      if (values.no_zones) return t('Thiếu dữ liệu môi trường: nhà chưa có Zone')
      const zoneList: { zone_name?: unknown; valid_pct?: unknown; missing_hours?: unknown }[] = Array.isArray(values.zones)
        ? values.zones
        : []
      // Ngày tính theo số giờ mất số đo (backend từ 12/2026), ngày cũ còn % mẫu hợp lệ: cùng câu với web
      if (typeof values.max_hours === 'number') {
        return t('Thiếu dữ liệu môi trường: mất số đo nhiệt độ, độ ẩm quá {hours} giờ trong ngày ({zones})', {
          hours: numberOf(values.max_hours),
          zones: zoneList
            .map(zone => `${textOf(zone.zone_name)} ${t('{value} giờ', { value: numberOf(zone.missing_hours) })}`)
            .join(', '),
        })
      }
      const zones = zoneList.map(zone => `${textOf(zone.zone_name)} ${numberOf(zone.valid_pct)} %`).join(', ')
      return t('Thiếu dữ liệu môi trường: mẫu nhiệt độ, độ ẩm hợp lệ dưới {pct} % ({zones})', {
        pct: numberOf(values.min_pct),
        zones,
      })
    }
    case 'NOT_ASSESSED':
      return reason.source === 'air' ? t('Chưa xét không khí (thiếu mẫu NH3, CO2)') : t('Chưa xét tiếng ồn (thiếu mẫu độ ồn)')
    case 'ENV_IN_RANGE':
      return t('Môi trường: {zone} chỉ {pct} % thời gian nhiệt độ, độ ẩm trong ngưỡng ({level})', {
        zone: textOf(values.zone_name),
        pct: numberOf(values.in_range_pct),
        level,
      })
    case 'AIR_OVER_LIMIT':
      return t('Không khí: NH3 hoặc CO2 vượt ngưỡng {hours} giờ ở {zone} ({level})', {
        hours: numberOf(values.hours),
        zone: textOf(values.zone_name),
        level,
      })
    case 'FLOCK_DROP':
      return t('Đàn chim: tỷ lệ chim về {rate} %, giảm {drop} % so với trung bình {days} ngày trước ({average} %) ({level})', {
        rate: numberOf(values.return_rate),
        drop: numberOf(values.drop_pct),
        days: numberOf(values.baseline_days),
        average: numberOf(values.baseline_avg),
        level,
      })
    case 'FLOCK_NO_BASELINE':
      return t('Đàn chim: chưa đủ {days} ngày để so sánh tỷ lệ chim về', { days: numberOf(values.min_days) })
    case 'NOISE_EPISODES':
      return t('Tiếng ồn: {episodes} đợt ồn bất thường ({level})', { episodes: numberOf(values.episodes), level })
    case 'RAIN_DOWNGRADE':
      return t('Mưa từ {mm} mm/giờ trùng phiên đếm và đợt ồn nên hạ từ Cần xử lý xuống Cần theo dõi', {
        mm: numberOf(values.mm_per_hour),
      })
    case 'WEATHER_UNAVAILABLE':
      return t('Không có dữ liệu thời tiết')
    case 'ATTRACTING_STAGE':
      return t('Đàn chim: nhà đang ở giai đoạn dẫn dụ, không xét tỷ lệ chim về')
    case 'ALL_NORMAL':
      return t('Các chỉ số đã xét đều bình thường')
  }
}
// Cộng / trừ số ngày trên ngày YYYY-MM-DD (tính theo UTC nên không lệch vì múi giờ máy)
export function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}
// Ngày YYYY-MM-DD thành dd/MM
export function formatHealthDate(date: string): string {
  return formatDayMonth(parseISO(date))
}
// Ngày cuối còn chấm được, dd/MM: rating_deadline là đầu ngày thứ 8 (đã hết hạn) nên lùi 1 mili giây
export function formatLastRatingDay(deadline: string): string {
  return formatHealthDate(getVietnamDate(Date.parse(deadline) - 1))
}
// Khoảng có thể còn ngày chờ chấm: 7 ngày trước tới hôm nay (giờ Việt Nam)
export function getPendingRatingRange(now: number = Date.now()): { from: string; to: string } {
  const to = getVietnamDate(now)
  return { from: shiftDate(to, -RATING_WINDOW_DAYS), to }
}
// Dòng phụ nói người dùng đã làm gì với ngày đó: chờ chấm thì nhắc hạn, bỏ qua / hết hạn thì ghi rõ; đã chấm hoặc không phải
// người chấm thì null
export function getMyRatingCaption(day: Pick<HouseHealthDay, 'my_rating_state' | 'rating_deadline'>): string | null {
  const state = day.my_rating_state
  if (state === 'PENDING') return t('Chờ bạn đánh giá · hạn {date}', { date: formatLastRatingDay(day.rating_deadline) })
  if (state === 'SKIPPED' || state === 'EXPIRED') return getRatingStateLabel(state)
  return null
}
// Tải lại danh sách ngày (chờ chấm, ngày của nhà) và báo cáo; chi tiết ngày do màn tự tải
export function refreshHealthDayLists(queryClient: QueryClient): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['health-days'], predicate: query => query.queryKey[1] !== 'detail' }),
    queryClient.invalidateQueries({ queryKey: ['health-reports'] }),
  ]).then(() => undefined)
}
// Sau khi chấm, bỏ qua, sửa ghi chú: ghi ngày backend trả vào cache rồi tải lại danh sách ngày và báo cáo,
// vì đánh giá của người dùng vừa đổi ở các chỗ đó
export function storeSavedHealthDay(queryClient: QueryClient, day: HouseHealthDay): Promise<void> {
  queryClient.setQueryData(['health-days', 'detail', day._id], day)
  return refreshHealthDayLists(queryClient)
}
// Một nhóm trên màn "Đánh giá ngày": một nhà và các ngày của nhà đó còn chờ người dùng chấm
export interface PendingDayGroup {
  houseId: string
  houseName: string
  days: HouseHealthDay[]
}
// Ngày chờ chấm chia theo nhà, mới nhất trước: nhà có ngày chờ mới nhất đứng đầu, trong mỗi nhà ngày mới nhất trước. Chỉ xếp
// được ngày trong khoảng from…to (hạn chấm vài ngày) nên đi từng ngày từ to lùi về from, không cần sắp xếp
export function groupPendingDaysByHouse(days: HouseHealthDay[], from: string, to: string): PendingDayGroup[] {
  const daysByDate = new Map<string, HouseHealthDay[]>()
  for (const day of days) daysByDate.set(day.date, [...(daysByDate.get(day.date) ?? []), day])
  const groupByHouseId = new Map<string, PendingDayGroup>()
  for (let date = to; date >= from; date = shiftDate(date, -1)) {
    for (const day of daysByDate.get(date) ?? []) {
      const group = groupByHouseId.get(day.house_id)
      if (group) group.days.push(day)
      else groupByHouseId.set(day.house_id, { houseId: day.house_id, houseName: day.house_name || '_', days: [day] })
    }
  }
  return [...groupByHouseId.values()]
}
// Trạng thái ngày hôm nay trên thẻ nhà (ANALYTICS-FR-015): hiện cả khi người xem chưa chấm (BR-31, Report 3 4.2.14); chưa tính
// hôm nay thì ghi chưa tính; thiếu dữ liệu là INSUFFICIENT_DATA
export type HouseDayDisplay = { kind: 'status'; status: HealthDayStatus } | { kind: 'not-computed' }
export function getHouseDayDisplay(
  overview: { status: HealthRatingValue | null; status_reason: string | null } | undefined,
): HouseDayDisplay | null {
  if (!overview) return null
  if (overview.status) return { kind: 'status', status: overview.status }
  if (overview.status_reason === 'INSUFFICIENT_DATA') return { kind: 'status', status: 'INSUFFICIENT_DATA' }
  return { kind: 'not-computed' }
}
// Thứ tự nặng nhẹ của 3 mức chấm, để biết ai báo nặng hơn
const RATING_SEVERITY: Record<HealthRatingValue, number> = { GOOD: 0, WATCH: 1, ACTION: 2 }
// Chiều lệch của một lượt chấm (EXPERT-FR-022), như web: người chấm báo nặng hơn hệ thống lúc chấm, hay hệ thống báo nặng hơn
export function getDisagreementDirection(rating: HealthRatingValue, snapshotStatus: HealthRatingValue): 'STRICTER' | 'LENIENT' {
  return RATING_SEVERITY[rating] > RATING_SEVERITY[snapshotStatus] ? 'STRICTER' : 'LENIENT'
}
// Tổng số lượt chấm khác hệ thống của các ngày
export function countDisagreements(days: readonly { disagreements: readonly unknown[] }[]): number {
  return days.reduce((total, day) => total + day.disagreements.length, 0)
}
// Tỷ lệ 0–1 của độ khớp thành phần trăm 1 chữ số lẻ ("87,5%"); chưa đủ dữ liệu (null) thì "_"
export function formatEvaluationRate(rate: number | null | undefined): string {
  return rate === null || rate === undefined || Number.isNaN(rate) ? '_' : formatPercentValue(rate * 100, 1)
}
// Kappa, AC1: 2 chữ số lẻ; null thì "_"
export function formatAgreementIndex(value: number | null | undefined): string {
  return value === null || value === undefined || Number.isNaN(value) ? '_' : formatDecimal(value, 2)
}
export interface PendingTasksSummary {
  total: number
  summary: string
}
// Tổng số việc và câu tóm tắt theo từng loại: "2 nhà chờ đánh giá ngày · 1 cảnh báo chờ quyết định"
export function summarizePendingTasks(pendingDays: HouseHealthDay[], pendingVerdictCount: number): PendingTasksSummary {
  const houseCount = new Set(pendingDays.map(day => day.house_id)).size
  const parts = [
    houseCount > 0 ? t('{count} nhà chờ đánh giá ngày', { count: houseCount }) : null,
    pendingVerdictCount > 0 ? t('{count} cảnh báo chờ quyết định', { count: pendingVerdictCount }) : null,
  ]
  return {
    // Đếm theo từng việc (cặp nhà + ngày), không theo số loại việc
    total: pendingDays.length + pendingVerdictCount,
    summary: parts.filter(Boolean).join(' · '),
  }
}
// Tỷ lệ 0–1 của độ khớp thành phần trăm 1 chữ số lẻ ("82,5%"); thiếu thì "_"
export function formatRatioPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '_'
  return formatPercentValue(value * 100, 1)
}
