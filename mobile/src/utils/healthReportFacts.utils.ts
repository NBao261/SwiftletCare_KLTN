import type { AlertType, HealthDayStatus, HealthReportZoneSection, HouseHealthReport, HouseHealthReportKind, Role } from '@/types'
import { FILTERABLE_ALERT_TYPES } from '@/utils/alertList.utils'
import { formatHealthReason, getHealthStatusLabel } from '@/utils/healthDay.utils'
import { getAlertTypeLabel, getRoleLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { formatDecimal } from '@/utils/number.utils'

// Số liệu của một báo cáo sức khỏe nhà, dùng chung cho trang chi tiết và file PDF (như web: healthReport.utils dùng chung cho màn và
// PDF), để hai nơi luôn ra đúng một con số. Thứ tự và câu theo trang báo cáo của web (HealthReportView, user 02/12/2026)

export const REPORT_NO_VALUE = '_'
export const REPORT_STATUSES: readonly HealthDayStatus[] = ['GOOD', 'WATCH', 'ACTION', 'INSUFFICIENT_DATA']
const KNOWN_ALERT_TYPES: ReadonlySet<string> = new Set(FILTERABLE_ALERT_TYPES)
const DAY_MS = 24 * 60 * 60 * 1000

const KIND_TITLES: Record<HouseHealthReportKind, string> = {
  DAILY: 'Báo cáo ngày',
  WEEKLY: 'Báo cáo tuần',
  MONTHLY: 'Báo cáo tháng',
  CUSTOM: 'Báo cáo theo yêu cầu',
}

export interface ReportFact {
  label: string
  value: string
}

export interface ReportRatingItem {
  name: string
  role: string
  // null: người đó đã bỏ qua ngày
  rating: HealthDayStatus | null
  note: string | null
  at: string
}

export interface ReportDayRow {
  dayId: string
  date: string
  status: HealthDayStatus
  computedAt: string | null
  // "92,5 %" (kèm "(thiếu phiên)" khi ngày thiếu phiên đếm) hoặc "_"
  returnRate: string
  reasons: string[]
  ratingItems: ReportRatingItem[]
}

// "Báo cáo tuần"…
export function getReportKindTitle(kind: HouseHealthReportKind): string {
  return t(KIND_TITLES[kind])
}

// Số đo tối đa 1 chữ số lẻ (như web: exact(value, 1))
export function formatReportNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10
  return formatDecimal(rounded, Number.isInteger(rounded) ? 0 : 1)
}

export function formatReportPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? REPORT_NO_VALUE : `${formatReportNumber(value)} %`
}

// 'YYYY-MM-DD' → 'DD/MM/YYYY'
export function formatReportDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
}

// Các ngày trong kỳ chưa có trạng thái, cũ trước. Hệ thống chỉ tính ngày từ buổi tối đầu tiên nó chạy cho nhà và không tính bù ngày
// trước đó (assessAllHouses ở backend), nên báo cáo của nhà mới, hay kỳ có ngày cuối là hôm nay khi chưa tới buổi tối, thiếu ngày
export function getMissingReportDates(report: Pick<HouseHealthReport, 'period_start' | 'period_end' | 'days'>): string[] {
  const assessed = new Set((report.days ?? []).map(day => day.date))
  const missing: string[] = []
  const end = Date.parse(`${report.period_end}T00:00:00Z`)
  for (let time = Date.parse(`${report.period_start}T00:00:00Z`); time <= end; time += DAY_MS) {
    const date = new Date(time).toISOString().slice(0, 10)
    if (!assessed.has(date)) missing.push(date)
  }
  return missing
}

export function countIncompleteDays(report: HouseHealthReport): number {
  return (report.house_metrics?.return_rate_trend ?? []).filter(day => !day.complete).length
}

// Bỏ loại đếm 0; loại không có nhãn gom thành "N loại khác" (như web countsText), mỗi loại một dòng, số đứng đầu dòng cho dễ đọc
// ("6 Dự báo sắp vượt ngưỡng" — user, 03/12/2026)
function countsText(counts: Partial<Record<string, number>> | undefined): string {
  const lines: string[] = []
  let other = 0
  for (const [type, count] of Object.entries(counts ?? {})) {
    if (!count || count <= 0) continue
    if (KNOWN_ALERT_TYPES.has(type)) lines.push(`${count} ${getAlertTypeLabel(type as AlertType)}`)
    else other += count
  }
  if (other > 0) lines.push(t('{count} loại khác', { count: other }))
  return lines.length === 0 ? REPORT_NO_VALUE : lines.join('\n')
}

// Cảnh báo suy luận theo kết luận của chuyên gia: chỉ phần khác 0, mỗi phần một dòng
function inferredText(inferred: HealthReportZoneSection['inferred_alerts']): string {
  if (!inferred) return REPORT_NO_VALUE
  const parts = [
    inferred.confirmed > 0 ? t('{count} xác nhận', { count: inferred.confirmed }) : null,
    inferred.dismissed > 0 ? t('{count} bác bỏ', { count: inferred.dismissed }) : null,
    inferred.pending > 0 ? t('{count} cảnh báo chờ chuyên gia', { count: inferred.pending }) : null,
  ].filter((part): part is string => part !== null)
  return parts.length === 0 ? REPORT_NO_VALUE : parts.join('\n')
}

const averageMax = (average: number | null, max: number | null, unit: string) =>
  average === null && max === null
    ? REPORT_NO_VALUE
    : `${average === null ? REPORT_NO_VALUE : formatReportNumber(average)} / ${max === null ? REPORT_NO_VALUE : formatReportNumber(max)} ${unit}`

// Tiêu đề cột một Zone: "Tầng 1 (288 mẫu)"
export function getZoneHeader(section: HealthReportZoneSection): string {
  return `${section.zone_name} (${t('{count} mẫu', { count: section.sample_count })})`
}

// 9 chỉ số của một Zone, đúng thứ tự của web (zoneFacts)
export function getZoneFacts(section: HealthReportZoneSection): ReportFact[] {
  return [
    { label: t('Nhiệt độ trong ngưỡng'), value: formatReportPercent(section.temp_in_range_pct) },
    { label: t('Độ ẩm trong ngưỡng'), value: formatReportPercent(section.humidity_in_range_pct) },
    { label: t('Thời gian tự động'), value: formatReportPercent(section.auto_mode_pct) },
    { label: t('Lần đổi phun sương / thông gió'), value: `${section.misting_switches} / ${section.ventilation_switches}` },
    { label: t('NH3 trung bình / cao nhất'), value: averageMax(section.nh3_avg, section.nh3_max, 'ppm') },
    { label: t('CO2 trung bình / cao nhất'), value: averageMax(section.co2_avg, section.co2_max, 'ppm') },
    { label: t('Cảnh báo'), value: countsText(section.alerts_by_type) },
    { label: t('Cảnh báo suy luận'), value: inferredText(section.inferred_alerts) },
    { label: t('Lỗi thiết bị'), value: countsText(section.device_faults) },
  ]
}

// Thời tiết cả kỳ, đúng giá trị backend trả (nhiệt độ thấp – cao, độ ẩm trung bình, lượng mưa, số ngày mưa); không có dữ liệu thì null
export function getWeatherFacts(report: HouseHealthReport): ReportFact[] | null {
  const weather = report.house_metrics?.weather
  if (!weather) return null
  return [
    {
      label: t('Nhiệt độ'),
      value:
        weather.temperature_min === null || weather.temperature_max === null
          ? REPORT_NO_VALUE
          : `${formatReportNumber(weather.temperature_min)} – ${formatReportNumber(weather.temperature_max)} °C`,
    },
    { label: t('Độ ẩm trung bình'), value: formatReportPercent(weather.humidity_avg) },
    {
      label: t('Lượng mưa'),
      value: weather.precipitation_mm === null ? REPORT_NO_VALUE : `${formatReportNumber(weather.precipitation_mm)} mm`,
    },
    { label: t('Số ngày mưa'), value: String(weather.rain_days) },
  ]
}

// Một dòng mỗi ngày của kỳ, cũ trước (như web reportDayRows)
export function getReportDayRows(report: HouseHealthReport): ReportDayRow[] {
  const returnByDate = new Map((report.house_metrics?.return_rate_trend ?? []).map(day => [day.date, day]))
  return [...(report.days ?? [])]
    .sort((left, right) => left.date.localeCompare(right.date))
    .map(day => {
      const flock = returnByDate.get(day.date)
      const rate = flock?.return_rate ?? null
      return {
        dayId: day._id,
        date: day.date,
        status: day.current_status,
        computedAt: day.computed_at ?? null,
        returnRate:
          rate === null ? REPORT_NO_VALUE : `${formatReportNumber(rate)} %${flock?.complete ? '' : ` (${t('thiếu phiên')})`}`,
        reasons: day.current_reasons.map(formatHealthReason),
        ratingItems: day.ratings.map(rating => ({
          name: rating.by.full_name ?? REPORT_NO_VALUE,
          role: getRoleLabel(rating.role as Role),
          rating: rating.outcome === 'RATED' && rating.rating ? (rating.rating as HealthDayStatus) : null,
          note: rating.note,
          at: rating.at,
        })),
      }
    })
}

// Một lượt đánh giá thành một dòng chữ (bản PDF): "Tên (Vai trò): Tốt — ghi chú"
export function formatRatingLine(item: ReportRatingItem): string {
  const verdict = item.rating ? getHealthStatusLabel(item.rating) : t('Bỏ qua')
  return `${item.name} (${item.role}): ${verdict}${item.note ? ` — ${item.note}` : ''}`
}
