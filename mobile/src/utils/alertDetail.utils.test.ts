import { describe, expect, it } from '@jest/globals'
import type { Alert } from '@/types'
import { describeAlertDetail, getAlertMetrics, getAutoCloseText } from '@/utils/alertDetail.utils'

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
        metadata: { sessionDate: '2026-11-01', returnRate: 70, avg: 90, dropPct: 22.2, limit: 20 },
      }),
    )
    expect(rate).toHaveLength(2)
    expect(describeAlertDetail(buildAlert('c', { type: 'FORECAST_BREACH', metadata: {} }))).toEqual([])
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
