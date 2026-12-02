import { describe, expect, it } from '@jest/globals'
import type { HouseHealthReport } from '@/types'
import {
  buildHealthReportHtml,
  escapeHtml,
  formatPdfReportPeriod,
  getHealthReportPdfFileName,
} from '@/utils/healthReportHtml.utils'

describe('healthReportHtml.utils', () => {
  it('chữ người dùng nhập không thành thẻ HTML', () => {
    expect(escapeHtml('<b>"A" & \'B\'</b>')).toBe('&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;')
  })

  it('trang báo cáo có tên nhà, kết luận đã thoát ký tự và các ngày', () => {
    const report = {
      _id: 'r1',
      farm_id: 'f1',
      house_id: 'h1',
      house_name: 'Nhà <A>',
      kind: 'WEEKLY',
      period_start: '2026-11-23',
      period_end: '2026-11-29',
      generated_at: '2026-11-30T01:00:00.000Z',
      has_conclusion: true,
      status_counts: { GOOD: 5, WATCH: 2 },
      house_metrics: {
        return_rate_trend: [{ date: '2026-11-23', return_rate: 92.5, complete: true }],
        avg_return_rate: 90,
        weather: null,
      },
      days: [],
      expert_conclusion: { text: 'Ổn <script>', by: { _id: 'u1', full_name: 'Chuyên gia' }, at: '2026-11-30T02:00:00.000Z' },
    } as unknown as HouseHealthReport
    const html = buildHealthReportHtml(report)
    expect(html).toContain('Nhà &lt;A&gt;')
    expect(html).toContain('Ổn &lt;script&gt;')
    expect(html).not.toContain('<script>')
    expect(html).toContain('Tỷ lệ về tổ trung bình: 90 %')
    // Cùng khung bản web: các mục theo đúng thứ tự, có phần theo Zone
    const order = ['Trạng thái các ngày', 'Đàn chim', 'Thời tiết', 'Kết luận của chuyên gia', 'Các ngày', 'Theo Zone']
    const positions = order.map(title => html.indexOf(title))
    expect(positions.every(position => position > 0)).toBe(true)
    expect([...positions].sort((first, second) => first - second)).toEqual(positions)
    expect(html).toContain('Nhà yến chưa có Zone')
  })
})

describe('tên tệp và kỳ của PDF (giống web)', () => {
  it('tên tệp bao-cao-suc-khoe-<từ>_<đến>.pdf', () => {
    expect(getHealthReportPdfFileName({ period_start: '2026-11-23', period_end: '2026-11-29' })).toBe(
      'bao-cao-suc-khoe-2026-11-23_2026-11-29.pdf',
    )
  })

  it('kỳ: một ngày, tháng, khoảng cùng năm, khoảng khác năm', () => {
    expect(formatPdfReportPeriod({ kind: 'DAILY', period_start: '2026-11-02', period_end: '2026-11-02' })).toBe('02/11/2026')
    expect(formatPdfReportPeriod({ kind: 'MONTHLY', period_start: '2026-10-01', period_end: '2026-10-31' })).toBe('Tháng 10/2026')
    expect(formatPdfReportPeriod({ kind: 'WEEKLY', period_start: '2026-10-26', period_end: '2026-11-01' })).toBe(
      '26/10 – 01/11/2026',
    )
    expect(formatPdfReportPeriod({ kind: 'CUSTOM', period_start: '2026-12-28', period_end: '2027-01-03' })).toBe(
      '28/12/2026 – 03/01/2027',
    )
  })
})

describe('bản xem trước', () => {
  it('xem trước có khung A4 và viewport, bản in thì không', () => {
    const report = {
      _id: 'r1',
      house_name: 'Nhà A',
      kind: 'DAILY',
      period_start: '2026-11-30',
      period_end: '2026-11-30',
      generated_at: '2026-11-30T01:00:00.000Z',
      expert_conclusion: null,
    } as unknown as HouseHealthReport
    expect(buildHealthReportHtml(report, null, true)).toContain('name="viewport"')
    expect(buildHealthReportHtml(report)).not.toContain('name="viewport"')
  })
})
