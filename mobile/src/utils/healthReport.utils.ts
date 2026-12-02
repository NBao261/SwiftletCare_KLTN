import type { ExpertConclusion, HouseHealthReportKind, HouseHealthReportSummary } from '@/types'
import { getIsoWeekNumber } from '@/utils/date.utils'
import { formatHealthDate } from '@/utils/healthDay.utils'
import { t } from '@/utils/i18n.utils'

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
