import { describe, expect, it } from '@jest/globals'
import type { HealthReason, HouseHealthDay } from '@/types'
import {
  countDisagreements,
  formatAgreementIndex,
  formatEvaluationRate,
  formatHealthReason,
  formatIndicatorValue,
  formatLastRatingDay,
  getDisagreementDirection,
  getHouseDayDisplay,
  getMyRatingCaption,
  getPendingRatingRange,
  groupPendingDaysByHouse,
  shiftDate,
  formatRatioPercent,
  summarizePendingTasks,
} from '@/utils/healthDay.utils'

// Ngày tối thiểu cho test; mặc định còn chờ chấm nhưng vẫn có đủ trạng thái (BR-31, Report 3 4.2.14)
function buildDay(houseId: string, date: string, overrides: Partial<HouseHealthDay> = {}): HouseHealthDay {
  return {
    _id: `${houseId}-${date}`,
    house_id: houseId,
    house_name: houseId,
    farm_id: 'farm-1',
    date,
    weather: null,
    my_rating_state: 'PENDING',
    rating_deadline: `${date}T17:00:00.000Z`,
    indicators: {},
    completeness: {},
    current_status: 'GOOD',
    current_reasons: [],
    ratings: [],
    ...overrides,
  }
}
function reason(
  code: HealthReason['code'],
  values: Record<string, unknown> = {},
  extra: Partial<HealthReason> = {},
): HealthReason {
  return { code, source: null, level: null, values, ...extra }
}
describe('formatHealthReason', () => {
  it('lý do một chỉ số lệch kèm mức viết thường', () => {
    expect(
      formatHealthReason(
        reason('ENV_IN_RANGE', { zone_name: 'Tầng 1', in_range_pct: 62.5 }, { source: 'environment', level: 'SLIGHT' }),
      ),
    ).toBe('Môi trường: Tầng 1 chỉ 62,5 % thời gian nhiệt độ, độ ẩm trong ngưỡng (lệch nhẹ)')
    expect(
      formatHealthReason(reason('AIR_OVER_LIMIT', { zone_name: 'Tầng 2', hours: 3 }, { source: 'air', level: 'CLEAR' })),
    ).toBe('Không khí: NH3 hoặc CO2 vượt ngưỡng 3 giờ ở Tầng 2 (lệch rõ)')
    expect(formatHealthReason(reason('NOISE_EPISODES', { episodes: 4 }, { source: 'noise', level: 'SLIGHT' }))).toBe(
      'Tiếng ồn: 4 đợt ồn bất thường (lệch nhẹ)',
    )
  })

  it('đàn chim giảm', () => {
    const text = formatHealthReason(
      reason(
        'FLOCK_DROP',
        { return_rate: 71.2, drop_pct: 18, baseline_avg: 86.8, baseline_days: 5 },
        { source: 'flock', level: 'CLEAR' },
      ),
    )
    expect(text).toBe('Đàn chim: tỷ lệ chim về 71,2 %, giảm 18 % so với trung bình 5 ngày trước (86,8 %) (lệch rõ)')
  })

  it('thiếu dữ liệu theo nguồn và số liệu', () => {
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'EVENING' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim: thiếu phiên chiều',
    )
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'NO_DEPARTURES' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim: phiên sáng không có chim ra',
    )
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'MORNING' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim: thiếu phiên sáng',
    )
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'NO_ARRIVALS' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim: phiên chiều không có chim về',
    )
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'NO_CAMERA' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim: nhà chưa có camera đếm chim',
    )
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'INCOMPLETE' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim: phiên đếm không đầy đủ vì camera đếm chim mất kết nối',
    )
    // Giá trị lạ: câu chung, không đoán là thiếu phiên sáng
    expect(formatHealthReason(reason('MISSING_DATA', { missing: 'SOMETHING_NEW' }, { source: 'flock' }))).toBe(
      'Thiếu dữ liệu đàn chim',
    )
    expect(formatHealthReason(reason('MISSING_DATA', { no_zones: true }, { source: 'environment' }))).toBe(
      'Thiếu dữ liệu môi trường: nhà chưa có Zone',
    )
    expect(
      formatHealthReason(
        reason('MISSING_DATA', { min_pct: 80, zones: [{ zone_name: 'Tầng 1', valid_pct: 41.5 }] }, { source: 'environment' }),
      ),
    ).toBe('Thiếu dữ liệu môi trường: mẫu nhiệt độ, độ ẩm hợp lệ dưới 80 % (Tầng 1 41,5 %)')
    // Ngày tính theo số giờ mất số đo: không còn % mẫu hợp lệ
    expect(
      formatHealthReason(
        reason(
          'MISSING_DATA',
          { max_hours: 2, zones: [{ zone_name: 'Tầng 1', missing_hours: 13.5 }] },
          { source: 'environment' },
        ),
      ),
    ).toBe('Thiếu dữ liệu môi trường: mất số đo nhiệt độ, độ ẩm quá 2 giờ trong ngày (Tầng 1 13,5 giờ)')
  })

  it('nguồn không xét, mưa, giai đoạn dẫn dụ, bình thường', () => {
    expect(formatHealthReason(reason('NOT_ASSESSED', {}, { source: 'air' }))).toBe('Chưa xét không khí (thiếu mẫu NH3, CO2)')
    expect(formatHealthReason(reason('NOT_ASSESSED', {}, { source: 'noise' }))).toBe('Chưa xét tiếng ồn (thiếu mẫu độ ồn)')
    expect(formatHealthReason(reason('RAIN_DOWNGRADE', { mm_per_hour: 1.5 }))).toBe(
      'Mưa từ 1,5 mm/giờ trùng phiên đếm và đợt ồn nên hạ từ Cần xử lý xuống Cần theo dõi',
    )
    expect(formatHealthReason(reason('ATTRACTING_STAGE'))).toBe('Đàn chim: nhà đang ở giai đoạn dẫn dụ, không xét tỷ lệ chim về')
    expect(formatHealthReason(reason('FLOCK_NO_BASELINE', { min_days: 3, baseline_days: 1 }))).toBe(
      'Đàn chim: chưa đủ 3 ngày để so sánh tỷ lệ chim về',
    )
    expect(formatHealthReason(reason('WEATHER_UNAVAILABLE'))).toBe('Không có dữ liệu thời tiết')
    expect(formatHealthReason(reason('ALL_NORMAL'))).toBe('Các chỉ số đã xét đều bình thường')
  })

  it('thiếu số liệu thì để trống, không in undefined', () => {
    expect(formatHealthReason(reason('NOISE_EPISODES', {}, { source: 'noise' }))).toBe('Tiếng ồn:  đợt ồn bất thường ()')
  })
})
describe('formatIndicatorValue', () => {
  it('đơn vị theo nguồn, thiếu thì "_"', () => {
    expect(formatIndicatorValue('environment', 92.4)).toBe('92,4 %')
    expect(formatIndicatorValue('air', 2)).toBe('2 giờ')
    expect(formatIndicatorValue('noise', 3)).toBe('3 đợt')
    expect(formatIndicatorValue('flock', null)).toBe('_')
  })
})
describe('ngày và hạn chấm', () => {
  it('cộng trừ ngày qua tháng', () => {
    expect(shiftDate('2026-11-01', -1)).toBe('2026-10-31')
    expect(shiftDate('2026-10-31', 1)).toBe('2026-11-01')
  })

  it('khoảng chờ chấm là 7 ngày trước tới hôm nay theo giờ Việt Nam', () => {
    // 20:00 UTC ngày 10/11 là 03:00 ngày 11/11 giờ Việt Nam
    expect(getPendingRatingRange(Date.parse('2026-11-10T20:00:00Z'))).toEqual({ from: '2026-11-04', to: '2026-11-11' })
  })

  it('ngày cuối còn chấm là ngay trước rating_deadline', () => {
    // Đầu ngày 09/11 giờ Việt Nam là 17:00 UTC ngày 08/11
    expect(formatLastRatingDay('2026-11-08T17:00:00.000Z')).toBe('08/11')
  })

  it('dòng phụ: chờ chấm nhắc hạn, bỏ qua / hết hạn ghi rõ, đã chấm hoặc không phải người chấm thì không có', () => {
    // Hạn là đầu ngày 09/11 giờ Việt Nam nên ngày cuối còn chấm là 08/11
    expect(getMyRatingCaption({ my_rating_state: 'PENDING', rating_deadline: '2026-11-08T17:00:00.000Z' })).toBe(
      'Chờ bạn đánh giá · hạn 08/11',
    )
    expect(getMyRatingCaption({ my_rating_state: 'SKIPPED', rating_deadline: '2026-11-08T17:00:00.000Z' })).toBe('Đã bỏ qua')
    expect(getMyRatingCaption({ my_rating_state: 'EXPIRED', rating_deadline: '2026-11-08T17:00:00.000Z' })).toBe(
      'Hết hạn đánh giá',
    )
    expect(getMyRatingCaption({ my_rating_state: 'RATED', rating_deadline: '2026-11-08T17:00:00.000Z' })).toBeNull()
    expect(getMyRatingCaption({ my_rating_state: null, rating_deadline: '2026-11-08T17:00:00.000Z' })).toBeNull()
  })
})
describe('getHouseDayDisplay', () => {
  const overview = { status: 'WATCH' as const, status_reason: null }

  it('có trạng thái thì hiện, kể cả khi người xem chưa chấm (BR-31); chưa có tổng quan thì không hiện gì', () => {
    expect(getHouseDayDisplay(overview)).toEqual({ kind: 'status', status: 'WATCH' })
    expect(getHouseDayDisplay(undefined)).toBeNull()
  })

  it('thiếu dữ liệu là INSUFFICIENT_DATA, chưa tính thì ghi chưa tính', () => {
    expect(getHouseDayDisplay({ status: null, status_reason: 'INSUFFICIENT_DATA' })).toEqual({
      kind: 'status',
      status: 'INSUFFICIENT_DATA',
    })
    expect(getHouseDayDisplay({ status: null, status_reason: 'NOT_COMPUTED' })).toEqual({ kind: 'not-computed' })
  })
})
describe('groupPendingDaysByHouse', () => {
  it('nhà có ngày chờ mới nhất đứng đầu, trong nhà ngày mới nhất trước, bỏ ngày ngoài khoảng', () => {
    const groups = groupPendingDaysByHouse(
      [
        buildDay('house-a', '2026-11-15'),
        buildDay('house-b', '2026-11-18'),
        buildDay('house-a', '2026-11-17'),
        buildDay('house-b', '2026-11-01'),
      ],
      '2026-11-12',
      '2026-11-19',
    )
    expect(groups.map(group => [group.houseId, group.days.map(day => day.date)])).toEqual([
      ['house-b', ['2026-11-18']],
      ['house-a', ['2026-11-17', '2026-11-15']],
    ])
  })

  it('không có ngày chờ thì không có nhóm', () => {
    expect(groupPendingDaysByHouse([], '2026-11-12', '2026-11-19')).toEqual([])
  })
})
describe('ngày lệch và độ khớp', () => {
  it('người chấm chọn mức nặng hơn hệ thống lúc chấm là báo nặng hơn, ngược lại hệ thống báo nặng hơn', () => {
    expect(getDisagreementDirection('ACTION', 'WATCH')).toBe('STRICTER')
    expect(getDisagreementDirection('WATCH', 'GOOD')).toBe('STRICTER')
    expect(getDisagreementDirection('GOOD', 'ACTION')).toBe('LENIENT')
  })

  it('đếm mọi lượt chấm lệch của các ngày', () => {
    expect(countDisagreements([{ disagreements: ['a', 'b'] }, { disagreements: ['c'] }])).toBe(3)
    expect(countDisagreements([])).toBe(0)
  })

  it('tỷ lệ 0–1 thành phần trăm 1 chữ số lẻ, chỉ số 2 chữ số lẻ; thiếu thì _', () => {
    expect(formatEvaluationRate(0.875)).toBe('87,5%')
    expect(formatEvaluationRate(null)).toBe('_')
    expect(formatAgreementIndex(0.6234)).toBe('0,62')
    expect(formatAgreementIndex(null)).toBe('_')
  })
})
describe('summarizePendingTasks', () => {
  it('tổng là số việc, không phải số loại việc', () => {
    const summary = summarizePendingTasks([buildDay('house-a', '2026-10-29'), buildDay('house-b', '2026-10-29')], 1)
    expect(summary.total).toBe(3)
    expect(summary.summary).toBe('2 nhà chờ đánh giá ngày · 1 cảnh báo chờ quyết định')
  })

  it('đếm nhà một lần dù nhà có nhiều ngày chờ', () => {
    const summary = summarizePendingTasks([buildDay('house-a', '2026-10-28'), buildDay('house-a', '2026-10-29')], 0)
    expect(summary).toEqual({ total: 2, summary: '1 nhà chờ đánh giá ngày' })
  })

  it('chỉ có cảnh báo chờ quyết định', () => {
    expect(summarizePendingTasks([], 2)).toEqual({ total: 2, summary: '2 cảnh báo chờ quyết định' })
  })

  it('không có việc thì tổng 0 và câu rỗng', () => {
    expect(summarizePendingTasks([], 0)).toEqual({ total: 0, summary: '' })
  })
})
describe('formatRatioPercent, formatAgreementIndex', () => {
  it('tỷ lệ 0–1 thành phần trăm 1 chữ số lẻ, hệ số 2 chữ số lẻ; thiếu thì "_"', () => {
    expect(formatRatioPercent(0.825)).toBe('82,5%')
    expect(formatRatioPercent(null)).toBe('_')
    expect(formatAgreementIndex(0.7234)).toBe('0,72')
    expect(formatAgreementIndex(undefined)).toBe('_')
  })
})
