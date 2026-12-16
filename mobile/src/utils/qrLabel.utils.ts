import { Colors } from '@/constants/theme'
import type { Zone } from '@/types'
import { escapeHtml } from '@/utils/healthReportHtml.utils'
import { t } from '@/utils/i18n.utils'

// Màu của trang in lấy từ bảng màu của app: chữ và mã Ink, viền cắt xám, nền trắng
export const LABEL_INK = Colors.light.text
export const LABEL_PAPER = Colors.light.surface
const LABEL_CUT_LINE = Colors.light.textSecondary

// Một dòng chữ cạnh mã; isStrong in đậm
export interface QrLabelLine {
  text: string
  isStrong?: boolean
}

// Một nhãn: mã QR đã vẽ thành SVG và các dòng chữ
export interface QrLabel {
  svg: string
  lines: QrLabelLine[]
}

// Các dòng của nhãn mã tầng như web: tên hệ thống, nhà, tầng · khu vực, cách dùng. Tên khu vực trùng "Tầng n" thì chỉ ghi một lần
export function buildFloorLabelLines(zone: Pick<Zone, 'name' | 'floor'>, houseName: string): QrLabelLine[] {
  const floorText = zone.floor ? t('Tầng {floor}', { floor: zone.floor }) : null
  const zoneText = floorText && floorText !== zone.name.trim() ? `${floorText} · ${zone.name}` : zone.name
  return [
    { text: 'SwiftletCare', isStrong: true },
    { text: houseName },
    { text: zoneText, isStrong: true },
    { text: t('Quét để chọn tầng khi thiết lập bộ điều khiển') },
  ]
}

// Trang in nhãn mã QR khổ 60 × 32 mm như printQrLabels của web: mã bên trái, chữ bên phải, viền nét đứt để cắt. SVG do thư viện
// qrcode vẽ từ mã của app nên nhúng thẳng; chữ người dùng đặt (tên nhà, khu vực) được thoát HTML
export function buildQrLabelsHtml(title: string, labels: QrLabel[]): string {
  const body = labels
    .map(label => {
      const lines = label.lines
        .map(line => `<div${line.isStrong ? ' class="strong"' : ''}>${escapeHtml(line.text)}</div>`)
        .join('')
      return `<div class="label">${label.svg}<div class="text">${lines}</div></div>`
    })
    .join('')
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
@page { margin: 8mm; }
body { margin: 0; font-family: Arial, sans-serif; color: ${LABEL_INK}; background: ${LABEL_PAPER}; display: flex; flex-wrap: wrap; gap: 4mm; }
.label { width: 60mm; height: 32mm; box-sizing: border-box; padding: 2mm; border: 1px dashed ${LABEL_CUT_LINE}; display: flex; align-items: center; gap: 2mm; break-inside: avoid; }
.label svg { width: 28mm; height: 28mm; flex-shrink: 0; }
.text { font-size: 8pt; line-height: 1.35; min-width: 0; overflow-wrap: anywhere; }
.strong { font-weight: bold; }
</style></head><body>${body}</body></html>`
}
