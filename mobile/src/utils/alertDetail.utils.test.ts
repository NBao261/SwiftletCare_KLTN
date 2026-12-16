import { describe, expect, it } from '@jest/globals'
import type { Alert } from '@/types'
import {
  buildAlertTimeline,
  describeAlertDetail,
  describeLatestForecast,
  getAutoCloseText,
  getEvidenceMetrics,
  getAlertMetrics,
  getForecastMetric,
  getForecastOutcome,
  getForecastOutcomeLabel,
} from '@/utils/alertDetail.utils'

// Cảnh báo tối thiểu cho test
function buildAlert(id: string, overrides: Partial<Alert> = {}): Alert {
  return {
    _id: id,
    farm_id: 'farm-1',
    zone_id: 'zone-1',
    type: 'THRESHOLD_BREACH',
    severity: 'MEDIUM',
    title: 'x',
    message: 'x',
    status: 'ACTIVE',
    created_at: '2026-11-01T01:00:00.000Z',
    ...overrides,
  }
}
describe('getAutoCloseText và describeAlertDetail', () => {
  it('điều kiện tự đóng theo code backend; loại không tự đóng thì đóng khi xử lý xong', () => {
    expect(getAutoCloseText('NODE_OFFLINE')).toBe('Tự đóng khi thiết bị kết nối lại')
    expect(getAutoCloseText('RS485_BUS_FAILURE')).toBe('Đóng khi sự cố được xử lý')
  })

  it('vượt ngưỡng NH3 ghi số đo, ngưỡng và câu không điều khiển quạt', () => {
    const lines = describeAlertDetail(
      buildAlert('a', { metadata: { breaches: [{ metric: 'nh3_ppm', value: 27, limit: 25, direction: 'above' }] } }),
    )
    expect(lines).toEqual(['NH3 27 ppm, vượt ngưỡng 25 ppm', 'NH3: giới hạn cảnh báo, không điều khiển quạt'])
  })

  it('tỉ lệ về tổ giảm và dự báo đọc đúng metadata; thiếu số thì không bịa dòng', () => {
    const rate = describeAlertDetail(
      buildAlert('b', {
        type: 'LOW_RETURN_RATE',
        metadata: { session_date: '2026-11-01', return_rate: 70, avg: 90, drop_pct: 22.2, limit: 20 },
      }),
    )
    expect(rate).toHaveLength(2)
    expect(describeAlertDetail(buildAlert('c', { type: 'FORECAST_BREACH', metadata: {} }))).toEqual([])
  })
})
describe('buildAlertTimeline', () => {
  it('xếp theo thời gian: tạo → nhắc lại → chuyên gia kết luận → chủ trại xác nhận', () => {
    const alert = buildAlert('a', {
      type: 'NOISE_ANOMALY',
      created_at: '2026-11-11T01:00:00.000Z',
      renotified_at: '2026-11-11T01:15:00.000Z',
      acknowledged_at: '2026-11-11T02:00:00.000Z',
      acknowledged_by: { _id: 'owner-1', full_name: 'Chủ trại B' },
      acknowledgement_note: 'Đã kiểm tra',
      expert_verdict: {
        result: 'CONFIRMED',
        note: 'Kiểm tra lại van phun sương',
        by: { _id: 'expert-1', full_name: 'Chuyên gia A' },
        role: 'DOMAIN_EXPERT',
        at: '2026-11-11T01:30:00.000Z',
      },
      status: 'ACKNOWLEDGED',
    })
    const timeline = buildAlertTimeline(alert)
    expect(timeline.map(entry => entry.key)).toEqual(['created', 'renotified', 'verdict', 'acknowledged'])
    expect(timeline[2]).toMatchObject({
      actor: 'Chuyên gia A',
      action: 'Kết luận: cảnh báo đúng',
      note: 'Kiểm tra lại van phun sương',
    })
    expect(timeline[3]).toMatchObject({ actor: 'Chủ trại B', note: 'Đã kiểm tra' })
  })

  it('bị bác bỏ thì có dòng đóng ngay sau kết luận; farm chưa có chuyên gia thì người kết luận là chủ trại', () => {
    const alert = buildAlert('b', {
      type: 'NOISE_ANOMALY',
      status: 'DISMISSED',
      expert_verdict: { result: 'REJECTED', note: 'Báo nhầm', by: null, role: 'FARM_OWNER', at: '2026-11-11T03:00:00.000Z' },
    })
    const timeline = buildAlertTimeline(alert)
    expect(timeline.map(entry => entry.key)).toEqual(['created', 'verdict', 'dismissed'])
    expect(timeline[1].actor).toBe('Chủ trại')
  })

  it('tự đóng không qua xác nhận thì lý do hệ thống nằm ở dòng đóng', () => {
    const alert = buildAlert('c', {
      status: 'RESOLVED',
      resolved_at: '2026-11-11T04:00:00.000Z',
      acknowledgement_note: 'Số đo đã trở lại trong ngưỡng',
    })
    const timeline = buildAlertTimeline(alert)
    expect(timeline.map(entry => entry.key)).toEqual(['created', 'resolved'])
    expect(timeline[1]).toMatchObject({ actor: 'Hệ thống', note: 'Số đo đã trở lại trong ngưỡng' })
  })
})
describe('getEvidenceMetrics: chỉ vẽ chỉ số có vấn đề', () => {
  const thresholds = { temp_min: 26, temp_max: 30, humidity_min: 75, humidity_max: 90, nh3_max: 10, co2_max: 1500 }
  const sample = (values: Record<string, number>) => ({ timestamp: '2026-12-03T10:00:00.000Z', ...values })

  it('tiếng ồn lạ luôn vẽ tiếng ồn; chỉ thêm chỉ số ra ngoài ngưỡng của Zone', () => {
    const samples = [sample({ temperature: 28, humidity: 70, nh3_ppm: 4, co2_ppm: 900, sound_db: 60 })]
    expect(getEvidenceMetrics({ type: 'NOISE_ANOMALY', metadata: {} }, samples, thresholds)).toEqual(['humidity', 'sound'])
  })

  it('mọi chỉ số trong ngưỡng và cảnh báo không nhắc chỉ số nào thì không vẽ', () => {
    const samples = [sample({ temperature: 28, humidity: 80, nh3_ppm: 4, co2_ppm: 900, sound_db: 50 })]
    expect(getEvidenceMetrics({ type: 'SENSOR_ANOMALY', metadata: {} }, samples, thresholds)).toEqual([])
  })

  it('chỉ số cảnh báo nhắc tới vẫn vẽ dù số đo trong ngưỡng; chưa có ngưỡng thì chỉ chỉ số được nhắc', () => {
    const metadata = { findings: [{ metric: 'co2_ppm', kind: 'STUCK' }] }
    const samples = [sample({ temperature: 31, co2_ppm: 900 })]
    expect(getEvidenceMetrics({ type: 'SENSOR_ANOMALY', metadata }, samples, thresholds)).toEqual(['temperature', 'co2'])
    expect(getEvidenceMetrics({ type: 'SENSOR_ANOMALY', metadata }, samples, undefined)).toEqual(['co2'])
  })
})
describe('describeAlertDetail — dữ liệu cảm biến bất thường', () => {
  it('không lặp câu chi tiết đã có trong message, vẫn ghi loại phát hiện và chỉ số', () => {
    const detail = 'CO2 nhảy bất thường 4 lần (lớn nhất 1181) giữa 2 lần đo liền nhau.'
    const lines = describeAlertDetail(
      buildAlert('s', {
        type: 'SENSOR_ANOMALY',
        message: `${detail} Nghi nhiễu đường truyền cảm biến hoặc cảm biến hỏng.`,
        metadata: { findings: [{ metric: 'co2_ppm', kind: 'SPIKE', detail }] },
      }),
    )
    expect(lines).toHaveLength(1)
    expect(lines[0]).not.toContain(detail)
    expect(lines[0]).toContain('CO2')
  })

  it('câu chi tiết không có trong message thì vẫn ghi', () => {
    const lines = describeAlertDetail(
      buildAlert('s', {
        type: 'SENSOR_ANOMALY',
        message: 'Dữ liệu cảm biến bất thường',
        metadata: { findings: [{ metric: 'humidity', kind: 'STUCK', detail: 'Độ ẩm đứng yên 2 giờ' }] },
      }),
    )
    expect(lines[0]).toContain('Độ ẩm đứng yên 2 giờ')
  })
})
describe('getAlertMetrics', () => {
  it('chỉ số cảnh báo nói tới, theo loại', () => {
    expect(getAlertMetrics(buildAlert('n', { type: 'NOISE_ANOMALY' }))).toEqual(['sound'])
    expect(
      getAlertMetrics(
        buildAlert('t', {
          metadata: {
            breaches: [
              { metric: 'humidity', value: 95, limit: 90, direction: 'above' },
              { metric: 'nh3_ppm', value: 27, limit: 25, direction: 'above' },
            ],
          },
        }),
      ),
    ).toEqual(['humidity', 'nh3'])
    expect(
      getAlertMetrics(buildAlert('f', { type: 'FORECAST_BREACH', metadata: { predicted: { metric: 'temperature' } } })),
    ).toEqual(['temperature'])
    expect(
      getAlertMetrics(
        buildAlert('s', {
          type: 'SENSOR_ANOMALY',
          metadata: { findings: [{ metric: 'co2_ppm' }, { metric: 'co2_ppm' }, { metric: 'humidity' }] },
        }),
      ),
    ).toEqual(['co2', 'humidity'])
  })

  it('không đọc được chỉ số nào thì null', () => {
    expect(getAlertMetrics(buildAlert('x', { type: 'SENSOR_ANOMALY', metadata: {} }))).toBeNull()
    expect(getAlertMetrics(buildAlert('y', { type: 'LOW_RETURN_RATE' }))).toBeNull()
  })
})

describe('getForecastOutcome', () => {
  it('đọc kết quả dự báo lúc tự đóng; chưa đóng hoặc loại khác thì null', () => {
    expect(getForecastOutcome(buildAlert('r', { type: 'FORECAST_BREACH', metadata: { outcome: 'REACHED' } }))).toBe('REACHED')
    expect(getForecastOutcome(buildAlert('n', { type: 'FORECAST_BREACH', metadata: { outcome: 'NOT_REACHED' } }))).toBe(
      'NOT_REACHED',
    )
    expect(getForecastOutcome(buildAlert('o', { type: 'FORECAST_BREACH', metadata: {} }))).toBeNull()
    expect(getForecastOutcome(buildAlert('t', { type: 'THRESHOLD_BREACH', metadata: { outcome: 'REACHED' } }))).toBeNull()
  })

  it('nhãn kết quả', () => {
    expect(getForecastOutcomeLabel('REACHED')).toBe('Đã vượt ngưỡng như dự báo')
    expect(getForecastOutcomeLabel('NOT_REACHED')).toBe('Không vượt ngưỡng')
  })
})

describe('dự báo trong cảnh báo "Sắp vượt ngưỡng"', () => {
  it('chỉ số lấy từ metadata lúc tạo cảnh báo, không rõ thì độ ẩm', () => {
    expect(getForecastMetric({ metadata: { predicted: { metric: 'temperature' } } })).toBe('temperature')
    expect(getForecastMetric({ metadata: { predicted: { metric: 'humidity' } } })).toBe('humidity')
    expect(getForecastMetric({})).toBe('humidity')
  })

  it('câu theo dự báo mới nhất: còn vượt thì có giá trị và ngưỡng, hết vượt hoặc vượt chỉ số khác thì nói không còn vượt', () => {
    const predicted = { metric: 'humidity' as const, direction: 'below' as const, limit: 75, value: 72.5, minutes_ahead: 40 }
    const text = describeLatestForecast('humidity', predicted)
    expect(text).toContain('có thể xuống 72,5%')
    expect(text).toContain('40 phút (ngưỡng 75%)')
    expect(describeLatestForecast('humidity', { ...predicted, direction: 'above' })).toContain('có thể lên')
    expect(describeLatestForecast('temperature', predicted)).toBe('Dự báo mới nhất không còn vượt ngưỡng trong 60 phút tới.')
    expect(describeLatestForecast('humidity', null)).toBe('Dự báo mới nhất không còn vượt ngưỡng trong 60 phút tới.')
  })
})
