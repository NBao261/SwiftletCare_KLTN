import { describe, expect, it } from '@jest/globals'
import type { HealthReportZoneSection, HouseHealthReport } from '@/types'
import {
  formatReportPercent,
  getMissingReportDates,
  getReportDayRows,
  getWeatherFacts,
  getZoneFacts,
  getZoneHeader,
} from '@/utils/healthReportFacts.utils'

const zone: HealthReportZoneSection = {
  zone_id: 'z1',
  zone_name: 'Tầng 1',
  sample_count: 288,
  temp_in_range_pct: 92.46,
  humidity_in_range_pct: 88,
  auto_mode_pct: null,
  misting_switches: 12,
  ventilation_switches: 4,
  alerts_by_type: { THRESHOLD_BREACH: 2, UNKNOWN_TYPE: 3 },
  inferred_alerts: { confirmed: 1, dismissed: 0, pending: 2 },
  device_faults: {},
  nh3_avg: null,
  nh3_max: null,
  co2_avg: 812.4,
  co2_max: 1500,
}

describe('healthReportFacts.utils', () => {
  it('9 chỉ số của Zone theo đúng thứ tự web, số đứng đầu dòng, loại lạ gom "N loại khác", trống là "_"', () => {
    const facts = getZoneFacts(zone)
    expect(facts).toHaveLength(9)
    expect(facts[0].value).toBe('92,5 %')
    expect(facts[2].value).toBe('_')
    expect(facts[3].value).toBe('12 / 4')
    expect(facts[4].value).toBe('_')
    expect(facts[5].value).toBe('812,4 / 1.500 ppm')
    expect(facts[6].value.split('\n')).toHaveLength(2)
    expect(facts[6].value).toContain('3 loại khác')
    expect(facts[6].value.split('\n').every(line => /^\d/.test(line))).toBe(true)
    expect(facts[7].value).toBe('1 xác nhận\n2 cảnh báo chờ chuyên gia')
    expect(facts[8].value).toBe('_')
    expect(getZoneHeader(zone)).toBe('Tầng 1 (288 mẫu)')
  })

  it('thời tiết đúng giá trị backend, không có thì null', () => {
    const report = {
      house_metrics: {
        return_rate_trend: [],
        avg_return_rate: null,
        weather: { temperature_min: 24.5, temperature_max: 31.2, humidity_avg: 80, precipitation_mm: 12.3, rain_days: 5 },
      },
    } as unknown as HouseHealthReport
    expect(getWeatherFacts(report)?.map(fact => fact.value)).toEqual(['24,5 – 31,2 °C', '80 %', '12,3 mm', '5'])
    expect(getWeatherFacts({ house_metrics: { weather: null } } as unknown as HouseHealthReport)).toBeNull()
  })

  it('các ngày cũ trước, tỷ lệ về tổ ghi thiếu phiên, lượt bỏ qua có rating null', () => {
    const report = {
      house_metrics: {
        return_rate_trend: [
          { date: '2026-11-24', return_rate: 90, complete: false },
          { date: '2026-11-23', return_rate: 92.5, complete: true },
        ],
      },
      days: [
        { _id: 'd2', date: '2026-11-24', current_status: 'WATCH', current_reasons: [], ratings: [] },
        {
          _id: 'd1',
          date: '2026-11-23',
          current_status: 'GOOD',
          current_reasons: [],
          ratings: [
            {
              by: { full_name: 'Thợ A' },
              role: 'FARM_TECHNICIAN',
              outcome: 'SKIPPED',
              rating: null,
              note: null,
              at: '2026-11-23T10:00:00.000Z',
            },
          ],
        },
      ],
    } as unknown as HouseHealthReport
    const rows = getReportDayRows(report)
    expect(rows.map(row => row.date)).toEqual(['2026-11-23', '2026-11-24'])
    expect(rows[0].returnRate).toBe('92,5 %')
    expect(rows[1].returnRate).toBe('90 % (thiếu phiên)')
    expect(rows[0].ratingItems[0].rating).toBeNull()
  })

  it('số phần trăm thiếu thì ghi "_"', () => {
    expect(formatReportPercent(null)).toBe('_')
  })

  it('ngày trong kỳ chưa có trạng thái, cũ trước', () => {
    const days = ['2026-11-30', '2026-12-01', '2026-12-02'].map(date => ({ date })) as unknown as HouseHealthReport['days']
    expect(getMissingReportDates({ period_start: '2026-11-26', period_end: '2026-12-02', days })).toEqual([
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
    ])
    expect(getMissingReportDates({ period_start: '2026-11-30', period_end: '2026-12-02', days })).toEqual([])
  })
})
