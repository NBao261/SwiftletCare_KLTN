import type { AlertType, ExpertConclusion, HealthDayStatus, HealthReportZoneSection, HouseHealthReport, HouseHealthReportKind, HouseHealthReportSummary } from '@/types'
import { formatDateTime, formatVietnamTime, getIsoWeekNumber, getVietnamDate } from '@/utils/date.utils'
import { formatHealthDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'
import { getAlertTypeShortLabel } from '@/utils/label.utils'
import { formatDecimal, formatPercentValue } from '@/utils/number.utils'

// Báo cáo theo yêu cầu dài tối đa 31 ngày (api-spec POST /health-reports)
export const CUSTOM_REPORT_MAX_DAYS = 31
const DAY_MS = 24 * 60 * 60 * 1000
// 4 loại kỳ báo cáo theo thứ tự chip (BR-33; CUSTOM do người dùng tạo)
export const REPORT_KINDS: readonly HouseHealthReportKind[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM']
const KIND_LABELS: Record<HouseHealthReportKind, string> = {
  DAILY: 'Ngày',
  WEEKLY: 'Tuần',
  MONTHLY: 'Tháng',
  CUSTOM: 'Theo yêu cầu',
}
export function getReportKindLabel(kind: HouseHealthReportKind): string {
  return t(KIND_LABELS[kind])
}
// Tên kỳ của báo cáo: "05/11", "Tuần 45 · 02/11 – 08/11", "Tháng 10/2026", "01/11 – 10/11"
export function formatReportPeriod(report: Pick<HouseHealthReportSummary, 'kind' | 'period_start' | 'period_end'>): string {
  const range = `${formatHealthDate(report.period_start)} – ${formatHealthDate(report.period_end)}`
  if (report.kind === 'DAILY') return formatHealthDate(report.period_start)
  if (report.kind === 'WEEKLY') return `${t('Tuần {week}', { week: getIsoWeekNumber(report.period_start) })} · ${range}`
  if (report.kind === 'MONTHLY') {
    const [year, month] = report.period_start.split('-')
    return t('Tháng {month}/{year}', { month, year })
  }
  return range
}
// Số ngày của khoảng from…to (YYYY-MM-DD), tính cả hai đầu
export function countDaysInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1
}
// Kiểm khoảng báo cáo theo yêu cầu trước khi gửi, như backend (400): câu lỗi, hoặc null khi hợp lệ
export function validateCustomReportRange(from: string, to: string, today: string): string | null {
  if (to > today) return t('Ngày cuối không được sau hôm nay')
  if (from > to) return t('Ngày đầu phải trước hoặc bằng ngày cuối')
  if (countDaysInclusive(from, to) > CUSTOM_REPORT_MAX_DAYS) {
    return t('Báo cáo dài tối đa {days} ngày', { days: CUSTOM_REPORT_MAX_DAYS })
  }
  return null
}
// EXPERT-FR-006 — chưa có kết luận thì chuyên gia nào cũng viết được; đã có thì chỉ người viết đầu tiên sửa (backend trả 403)
export function canEditConclusion(conclusion: ExpertConclusion | null | undefined, userId: string | null): boolean {
  return !conclusion || (userId !== null && conclusion.by._id === userId)
}
// Tên đầy đủ của loại báo cáo, cùng web (kindTitle.*)
const KIND_TITLES: Record<HouseHealthReportKind, string> = {
  DAILY: 'Báo cáo ngày',
  WEEKLY: 'Báo cáo tuần',
  MONTHLY: 'Báo cáo tháng',
  CUSTOM: 'Báo cáo theo yêu cầu',
}
export function getReportKindTitle(kind: HouseHealthReportKind): string {
  return t(KIND_TITLES[kind])
}
// Thứ tự trạng thái trong ô "Trạng thái các ngày", như web
export const REPORT_STATUSES: readonly HealthDayStatus[] = ['GOOD', 'WATCH', 'ACTION', 'INSUFFICIENT_DATA']
// Lúc tạo báo cáo: tạo ngay trong ngày cuối kỳ (VD báo cáo ngày lúc 19:25) chỉ ghi giờ để khỏi lặp ngày, như web
export function formatReportGeneratedAt(report: Pick<HouseHealthReportSummary, 'generated_at' | 'period_end'>): string {
  const isSameDay = getVietnamDate(Date.parse(report.generated_at)) === report.period_end
  return isSameDay ? formatVietnamTime(report.generated_at) : formatDateTime(report.generated_at)
}
// Số ngày trong kỳ thiếu phiên đếm (không tính vào tỷ lệ chim về trung bình)
export function countIncompleteReportDays(report: Pick<HouseHealthReport, 'house_metrics'>): number {
  return (report.house_metrics?.return_rate_trend ?? []).filter(day => !day.complete).length
}
export interface ReportFact {
  label: string
  value: string
}
function percentOrBlank(value: number | null): string {
  return value === null ? '_' : formatPercentValue(value)
}
function averageAndMax(average: number | null, max: number | null): string {
  if (average === null && max === null) return '_'
  const format = (value: number | null) => (value === null ? '_' : formatDecimal(value, 1))
  return `${format(average)} / ${format(max)} ppm`
}
// Số theo loại cảnh báo, bỏ loại đếm 0, mỗi loại một dòng; loại app chưa có tên gom thành "Khác N"; không có gì thì "_"
function countsText(counts: Partial<Record<string, number>> | undefined): string {
  const lines: string[] = []
  let other = 0
  for (const [type, count] of Object.entries(counts ?? {})) {
    if (!count || count <= 0) continue
    const label = getAlertTypeShortLabel(type as AlertType)
    if (label) lines.push(`${label} ${formatDecimal(count)}`)
    else other += count
  }
  if (other > 0) lines.push(t('Khác {n}', { n: other }))
  return lines.length === 0 ? '_' : lines.join('\n')
}
// Cảnh báo suy luận theo kết luận của chuyên gia: chỉ phần khác 0, mỗi phần một dòng
function inferredText(inferred: HealthReportZoneSection['inferred_alerts']): string {
  if (!inferred) return '_'
  const parts = [
    inferred.confirmed > 0 ? t('{n} xác nhận', { n: inferred.confirmed }) : null,
    inferred.dismissed > 0 ? t('{n} bác bỏ', { n: inferred.dismissed }) : null,
    inferred.pending > 0 ? t('{n} chờ chuyên gia', { n: inferred.pending }) : null,
  ].filter((part): part is string => part !== null)
  return parts.length === 0 ? '_' : parts.join('\n')
}
// Số liệu một Zone của báo cáo, đúng thứ tự và chữ của web (zoneFacts)
export function getZoneReportFacts(section: HealthReportZoneSection): ReportFact[] {
  return [
    { label: t('Nhiệt độ trong ngưỡng'), value: percentOrBlank(section.temp_in_range_pct) },
    { label: t('Độ ẩm trong ngưỡng'), value: percentOrBlank(section.humidity_in_range_pct) },
    { label: t('Thời gian tự động'), value: percentOrBlank(section.auto_mode_pct) },
    { label: t('Lần đổi phun sương / thông gió'), value: `${formatDecimal(section.misting_switches)} / ${formatDecimal(section.ventilation_switches)}` },
    { label: t('NH₃ trung bình / cao nhất'), value: averageAndMax(section.nh3_avg, section.nh3_max) },
    { label: t('CO₂ trung bình / cao nhất'), value: averageAndMax(section.co2_avg, section.co2_max) },
    { label: t('Cảnh báo'), value: countsText(section.alerts_by_type) },
    { label: t('Cảnh báo suy luận'), value: inferredText(section.inferred_alerts) },
    { label: t('Lỗi thiết bị'), value: countsText(section.device_faults) },
  ]
}
// Tỷ lệ chim về của một ngày trong kỳ: "86,5 %", thiếu phiên thì kèm "(thiếu phiên)", không có số thì "_"
export function formatReportDayReturnRate(report: Pick<HouseHealthReport, 'house_metrics'>, date: string): string {
  const day = report.house_metrics?.return_rate_trend.find(item => item.date === date)
  if (!day || day.return_rate === null) return '_'
  return `${formatPercentValue(day.return_rate)}${day.complete ? '' : ` (${t('thiếu phiên')})`}`
}
// Kỳ của báo cáo ngày / tuần / tháng chứa một ngày (popup "Tạo báo cáo", user 01/12/2026): tuần từ thứ Hai tới Chủ nhật như backend
// (ISO), tháng từ ngày 1 tới ngày cuối; ngày dạng 'YYYY-MM-DD' giờ Việt Nam
export function getReportPeriodOf(kind: Exclude<HouseHealthReportKind, 'CUSTOM'>, date: string): { start: string; end: string } {
  if (kind === 'DAILY') return { start: date, end: date }
  const time = Date.parse(`${date}T00:00:00Z`)
  if (kind === 'WEEKLY') {
    // getUTCDay: 0 = Chủ nhật; lùi về thứ Hai của tuần
    const offsetToMonday = (new Date(time).getUTCDay() + 6) % 7
    const monday = time - offsetToMonday * DAY_MS
    return { start: new Date(monday).toISOString().slice(0, 10), end: new Date(monday + 6 * DAY_MS).toISOString().slice(0, 10) }
  }
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const monthText = String(month).padStart(2, '0')
  return { start: `${year}-${monthText}-01`, end: `${year}-${monthText}-${String(lastDay).padStart(2, '0')}` }
}
