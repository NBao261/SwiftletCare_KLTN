import type { HouseHealthReport, HouseHealthReportSummary } from '@/types'
import { Colors } from '@/constants/theme'
import { formatDateTime } from '@/utils/date.utils'
import { getHealthStatusLabel } from '@/utils/healthDay.utils'
import {
  REPORT_NO_VALUE,
  REPORT_STATUSES,
  countIncompleteDays,
  formatRatingLine,
  formatReportDate,
  formatReportPercent,
  getReportDayRows,
  getWeatherFacts,
  getZoneFacts,
  getZoneHeader,
  type ReportFact,
} from '@/utils/healthReportFacts.utils'
import { getReportKindLabel } from '@/utils/healthReport.utils'
import { t } from '@/utils/i18n.utils'

// Cùng khung bản PDF của web (frontend/src/components/common/healthReportPdf.ts, user 01/12/2026): A4 dọc, lề 14 mm, chữ than chì,
// nhãn xám, bảng kẻ ô mảnh, dòng tiêu đề bảng nền xám rất nhạt, tối đa 3 Zone mỗi bảng, số trang ở chân trang
const PAGE_MARGIN_MM = 14
const ZONES_PER_TABLE = 3
// Màu lấy từ bảng màu của app (luật màu mobile), gần với màu bản web: chữ Ink, nhãn Ink mờ, kẻ ô mảnh, dòng tiêu đề bảng nền Paper
const CHARCOAL = Colors.light.text
const GRAY = Colors.light.textSecondary
const LINE = Colors.light.border
const HEAD_FILL = Colors.light.background
// Trang xem trước: một tờ A4 trắng trên nền Paper, rộng 794 px (A4 ở 96 dpi) rồi thu vừa màn hình điện thoại
const PREVIEW_PAGE_WIDTH_PX = 794
const PREVIEW_PAGE_MIN_HEIGHT_PX = 1123
const PAPER = Colors.light.background
const SHEET = Colors.light.surface
const NO_VALUE = REPORT_NO_VALUE
const FONT_FAMILY = 'PlusJakartaSans'

// Font nhúng vào PDF (base64 của tệp TTF); không có thì dùng font của máy
export interface PdfFonts {
  regular: string
  bold: string
}

// Chữ người dùng nhập (kết luận, tên nhà) không được thành thẻ HTML
export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

// Tên tệp PDF giống web: "bao-cao-suc-khoe-<từ ngày>_<đến ngày>.pdf"
export function getHealthReportPdfFileName(report: Pick<HouseHealthReportSummary, 'period_start' | 'period_end'>): string {
  return `bao-cao-suc-khoe-${report.period_start}_${report.period_end}.pdf`
}

// 'YYYY-MM-DD' → 'DD/MM/YYYY', 'DD/MM'
const formatFullDate = formatReportDate
const formatDayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`

// Kỳ gọn như web: "02/11/2026", "Tháng 10/2026", "26/10 – 01/11/2026"
export function formatPdfReportPeriod(report: Pick<HouseHealthReportSummary, 'kind' | 'period_start' | 'period_end'>): string {
  const { period_start: start, period_end: end } = report
  if (start === end) return formatFullDate(start)
  if (report.kind === 'MONTHLY') return t('Tháng {month}/{year}', { month: start.slice(5, 7), year: start.slice(0, 4) })
  const from = start.slice(0, 4) === end.slice(0, 4) ? formatDayMonth(start) : formatFullDate(start)
  return `${from} – ${formatFullDate(end)}`
}

// Ô bảng: thoát ký tự, xuống dòng giữ nguyên
const cell = (value: string) => escapeHtml(value).replace(/\n/g, '<br />')

const factsTable = (facts: ReportFact[]) =>
  `<table class="grid facts">${facts.map(fact => `<tr><td class="label">${cell(fact.label)}</td><td>${cell(fact.value)}</td></tr>`).join('')}</table>`

// @font-face cho font nhúng; không có font thì để trống
function fontFaces(fonts: PdfFonts | null): string {
  if (!fonts) return ''
  return `@font-face { font-family: '${FONT_FAMILY}'; font-weight: 400; src: url(data:font/ttf;base64,${fonts.regular}) format('truetype'); }
@font-face { font-family: '${FONT_FAMILY}'; font-weight: 700; src: url(data:font/ttf;base64,${fonts.bold}) format('truetype'); }`
}

// Trang HTML của một báo cáo sức khỏe nhà để in ra PDF và chia sẻ, cùng khung và thứ tự bản PDF của web: tiêu đề; nhà · loại · kỳ;
// lúc tạo; câu "chỉ báo, không phải chẩn đoán"; trạng thái các ngày; đàn chim; thời tiết (+ nguồn Open-Meteo); kết luận; các ngày;
// theo Zone (tối đa 3 Zone mỗi bảng); số trang ở chân trang
// isPreview: trang xem trước trong app (WebView) — cùng nội dung, đặt trong một tờ A4 trắng trên nền xám nhạt để thấy đúng như file PDF
export function buildHealthReportHtml(report: HouseHealthReport, fonts: PdfFonts | null = null, isPreview = false): string {
  const metrics = report.house_metrics
  const conclusion = report.expert_conclusion
  const incompleteDays = countIncompleteDays(report)

  const statusFacts = REPORT_STATUSES.map(status => ({
    label: getHealthStatusLabel(status),
    value: String(report.status_counts?.[status] ?? 0),
  }))

  const weatherFacts = getWeatherFacts(report)

  // Các ngày cũ trước, như web
  const dayRows = getReportDayRows(report)
    .map(
      row =>
        `<tr><td>${cell(formatFullDate(row.date))}</td><td>${cell(getHealthStatusLabel(row.status))}</td><td>${cell(
          row.returnRate,
        )}</td><td>${cell(row.reasons.join('\n') || NO_VALUE)}</td><td>${cell(
          row.ratingItems.map(formatRatingLine).join('\n') || NO_VALUE,
        )}</td></tr>`,
    )
    .join('')

  const sections = report.zone_sections ?? []
  const zoneTables: string[] = []
  for (let start = 0; start < sections.length; start += ZONES_PER_TABLE) {
    const group = sections.slice(start, start + ZONES_PER_TABLE)
    const facts = group.map(getZoneFacts)
    const head = `<tr><th>${cell(t('Chỉ số'))}</th>${group
      .map(section => `<th>${cell(getZoneHeader(section))}</th>`)
      .join('')}</tr>`
    const rows = facts[0]
      .map(
        (fact, row) =>
          `<tr><td class="label">${cell(fact.label)}</td>${facts.map(zone => `<td>${cell(zone[row].value)}</td>`).join('')}</tr>`,
      )
      .join('')
    zoneTables.push(`<table class="grid zones">${head}${rows}</table>`)
  }

  const editedText = conclusion?.edited_at ? ` · ${t('đã sửa {time}', { time: formatDateTime(conclusion.edited_at) })}` : ''

  const previewHead = isPreview ? `<meta name="viewport" content="width=${PREVIEW_PAGE_WIDTH_PX + 32}" />` : ''
  const previewStyle = isPreview
    ? `html { background: ${PAPER}; } body { width: ${PREVIEW_PAGE_WIDTH_PX}px; min-height: ${PREVIEW_PAGE_MIN_HEIGHT_PX}px; margin: 16px auto; padding: ${PAGE_MARGIN_MM}mm; background: ${SHEET}; border: 1px solid ${LINE}; }`
    : ''

  return `<!doctype html><html><head><meta charset="utf-8" />${previewHead}<style>
${fontFaces(fonts)}
@page { size: A4 portrait; margin: ${PAGE_MARGIN_MM}mm ${PAGE_MARGIN_MM}mm 16mm;
  @bottom-right { content: "${escapeHtml(t('Trang'))} " counter(page) "/" counter(pages); font-family: '${FONT_FAMILY}', sans-serif; font-size: 8pt; color: ${GRAY}; } }
* { box-sizing: border-box; }
body { margin: 0; font-family: '${FONT_FAMILY}', -apple-system, Roboto, sans-serif; color: ${CHARCOAL}; font-size: 10pt; line-height: 1.35; }
h1 { font-size: 16pt; font-weight: 700; margin: 0 0 2mm; }
h2 { font-size: 12pt; font-weight: 700; margin: 6mm 0 2mm; break-after: avoid; page-break-after: avoid; }
p { margin: 0 0 1.5mm; }
.subtitle { font-size: 11pt; }
.muted { font-size: 9pt; color: ${GRAY}; }
table.grid { width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 3mm; }
table.grid td, table.grid th { border: 0.2mm solid ${LINE}; padding: 1.8mm; text-align: left; vertical-align: top; }
table.grid th { background: ${HEAD_FILL}; font-weight: 700; }
table.grid tr { break-inside: avoid; page-break-inside: avoid; }
table.grid thead { display: table-header-group; }
table.facts td.label { width: 60mm; color: ${GRAY}; }
table.zones td.label { width: 55mm; color: ${GRAY}; }
table.days td:nth-child(1) { width: 22mm; } table.days td:nth-child(2) { width: 24mm; } table.days td:nth-child(3) { width: 26mm; }
${previewStyle}
</style></head><body>
<h1>${cell(t('Báo cáo sức khoẻ nhà yến'))}</h1>
<p class="subtitle">${cell(`${report.house_name} · ${getReportKindLabel(report.kind)} · ${formatPdfReportPeriod(report)}`)}</p>
<p class="muted">${cell(t('Tạo lúc {time}', { time: formatDateTime(report.generated_at) }))}</p>
<p class="muted">${cell(t('Trạng thái là chỉ báo từ dữ liệu, không phải chẩn đoán.'))}</p>

<h2>${cell(t('Trạng thái các ngày'))}</h2>
${factsTable(statusFacts)}

<h2>${cell(t('Đàn chim'))}</h2>
<p>${cell(`${t('Tỷ lệ về tổ trung bình')}: ${formatReportPercent(metrics?.avg_return_rate)}`)}</p>
${incompleteDays > 0 ? `<p class="muted">${cell(t('{count} ngày thiếu phiên đếm, không tính vào trung bình', { count: incompleteDays }))}</p>` : ''}

<h2>${cell(t('Thời tiết'))}</h2>
${weatherFacts ? `${factsTable(weatherFacts)}<p class="muted">${cell(t('Dữ liệu thời tiết: Open-Meteo.com'))}</p>` : `<p>${cell(t('Không có dữ liệu thời tiết'))}</p>`}

<h2>${cell(t('Kết luận của chuyên gia'))}</h2>
${
  conclusion
    ? `<p>${cell(conclusion.text)}</p><p class="muted">${cell(`${conclusion.by.full_name ?? NO_VALUE} · ${formatDateTime(conclusion.at)}${editedText}`)}</p>`
    : `<p>${cell(t('Chưa có kết luận'))}</p>`
}

<h2>${cell(t('Các ngày'))}</h2>
<table class="grid days"><thead><tr><th>${cell(t('Ngày'))}</th><th>${cell(t('Trạng thái'))}</th><th>${cell(t('Tỷ lệ về tổ'))}</th><th>${cell(
    t('Lý do'),
  )}</th><th>${cell(t('Các đánh giá'))}</th></tr></thead><tbody>${dayRows}</tbody></table>

<h2>${cell(t('Theo Zone'))}</h2>
${sections.length === 0 ? `<p>${cell(t('Nhà yến chưa có Zone'))}</p>` : zoneTables.join('')}
</body></html>`
}
