import { describe, expect, it } from '@jest/globals'
import type { HealthReportZoneSection } from '@/types'
import { canEditConclusion, countDaysInclusive, countIncompleteReportDays, formatReportDayReturnRate, formatReportGeneratedAt, formatReportPeriod, getZoneReportFacts, validateCustomReportRange, getReportPeriodOf } from '@/utils/healthReport.utils'

describe('formatReportPeriod', () => {
  it('tên kỳ theo loại báo cáo', () => {
    expect(formatReportPeriod({ kind: 'DAILY', period_start: '2026-11-05', period_end: '2026-11-05' })).toBe('05/11')
    expect(formatReportPeriod({ kind: 'WEEKLY', period_start: '2026-11-02', period_end: '2026-11-08' })).toBe(
      'Tuần 45 · 02/11 – 08/11',
    )
    expect(formatReportPeriod({ kind: 'MONTHLY', period_start: '2026-10-01', period_end: '2026-10-31' })).toBe('Tháng 10/2026')
    expect(formatReportPeriod({ kind: 'CUSTOM', period_start: '2026-11-01', period_end: '2026-11-10' })).toBe('01/11 – 10/11')
  })
})
describe('validateCustomReportRange', () => {
  const today = '2026-11-11'

  it('khoảng hợp lệ, tính cả hai đầu', () => {
    expect(countDaysInclusive('2026-11-01', '2026-11-01')).toBe(1)
    expect(countDaysInclusive('2026-10-12', '2026-11-11')).toBe(31)
    expect(validateCustomReportRange('2026-10-12', today, today)).toBeNull()
  })

  it('quá 31 ngày, đảo ngày, ngày cuối sau hôm nay', () => {
    expect(validateCustomReportRange('2026-10-11', today, today)).toBe('Báo cáo dài tối đa 31 ngày')
    expect(validateCustomReportRange('2026-11-05', '2026-11-04', today)).toBe('Ngày đầu phải trước hoặc bằng ngày cuối')
    expect(validateCustomReportRange('2026-11-05', '2026-11-12', today)).toBe('Ngày cuối không được sau hôm nay')
  })
})
describe('canEditConclusion', () => {
  const conclusion = { text: 'Ổn định', by: { _id: 'expert-a', full_name: 'Chuyên gia A' }, at: '2026-11-10T08:00:00Z' }

  it('chưa có kết luận thì chuyên gia nào cũng viết được', () => {
    expect(canEditConclusion(null, 'expert-b')).toBe(true)
    expect(canEditConclusion(undefined, 'expert-b')).toBe(true)
  })

  it('đã có kết luận thì chỉ tác giả sửa được (EXPERT-FR-006)', () => {
    expect(canEditConclusion(conclusion, 'expert-a')).toBe(true)
    expect(canEditConclusion(conclusion, 'expert-b')).toBe(false)
    expect(canEditConclusion(conclusion, null)).toBe(false)
  })
})
describe('chi tiết báo cáo, cùng web', () => {
  const metrics = {
    avg_return_rate: 80,
    weather: null,
    return_rate_trend: [
      { date: '2026-11-01', return_rate: 86.5, complete: true },
      { date: '2026-11-02', return_rate: 40, complete: false },
      { date: '2026-11-03', return_rate: null, complete: false },
    ],
  }

  it('đếm ngày thiếu phiên và ghi tỷ lệ chim về từng ngày', () => {
    expect(countIncompleteReportDays({ house_metrics: metrics })).toBe(2)
    expect(formatReportDayReturnRate({ house_metrics: metrics }, '2026-11-01')).toBe('86,5%')
    expect(formatReportDayReturnRate({ house_metrics: metrics }, '2026-11-02')).toBe('40,0% (thiếu phiên)')
    expect(formatReportDayReturnRate({ house_metrics: metrics }, '2026-11-03')).toBe('_')
  })

  it('tạo trong ngày cuối kỳ thì chỉ ghi giờ, không thì ghi cả ngày', () => {
    expect(formatReportGeneratedAt({ generated_at: '2026-11-02T12:25:00.000Z', period_end: '2026-11-02' })).toBe('19:25')
    expect(formatReportGeneratedAt({ generated_at: '2026-11-03T00:00:00.000Z', period_end: '2026-11-02' })).toContain('03/11/2026')
  })

  it('số liệu Zone đúng thứ tự web, bỏ loại đếm 0, mỗi loại một dòng', () => {
    const section: HealthReportZoneSection = {
      zone_id: 'zone-1',
      zone_name: 'Tầng 1',
      sample_count: 288,
      temp_in_range_pct: 92.5,
      humidity_in_range_pct: null,
      auto_mode_pct: 100,
      misting_switches: 12,
      ventilation_switches: 3,
      alerts_by_type: { THRESHOLD_BREACH: 2, NODE_OFFLINE: 0 },
      inferred_alerts: { confirmed: 1, dismissed: 0, pending: 2 },
      device_faults: {},
      nh3_avg: 4.2,
      nh3_max: null,
      co2_avg: null,
      co2_max: null,
    }
    const facts = getZoneReportFacts(section)
    expect(facts.map(fact => fact.label)[0]).toBe('Nhiệt độ trong ngưỡng')
    expect(facts[1].value).toBe('_')
    expect(facts[3].value).toBe('12 / 3')
    expect(facts[4].value).toBe('4,2 / _ ppm')
    expect(facts[5].value).toBe('_')
    expect(facts[6].value.split('\n')).toHaveLength(1)
    expect(facts[7].value).toBe('1 xác nhận\n2 chờ chuyên gia')
    expect(facts[8].value).toBe('_')
  })
})
describe('getReportPeriodOf', () => {
  it('ngày, tuần thứ Hai – Chủ nhật, tháng', () => {
    expect(getReportPeriodOf('DAILY', '2026-12-02')).toEqual({ start: '2026-12-02', end: '2026-12-02' })
    // 02/12/2026 là thứ Tư
    expect(getReportPeriodOf('WEEKLY', '2026-12-02')).toEqual({ start: '2026-11-30', end: '2026-12-06' })
    // Chủ nhật thuộc tuần bắt đầu từ thứ Hai trước đó
    expect(getReportPeriodOf('WEEKLY', '2026-12-06')).toEqual({ start: '2026-11-30', end: '2026-12-06' })
    expect(getReportPeriodOf('MONTHLY', '2028-02-15')).toEqual({ start: '2028-02-01', end: '2028-02-29' })
  })
})
