import { describe, expect, it } from '@jest/globals'
import type { Alert, VerdictStat } from '@/types'
import {
  getAlertHeadline,
  getForecastMinutesAhead,
  getHighestSeverity,
  getPumpOnBlockingAlerts,
  getSensitivityNote,
  parseConfirmationAlerts,
  pickMostUrgentAlert,
} from '@/utils/alert.utils'

// Cảnh báo đang mở tối thiểu cho test
function buildAlert(id: string, severity: Alert['severity'], createdAt: string): Alert {
  return {
    _id: id,
    farm_id: 'farm-1',
    type: 'THRESHOLD_BREACH',
    severity,
    title: `Cảnh báo ${id}`,
    message: '',
    status: 'ACTIVE',
    created_at: createdAt,
  }
}

describe('pickMostUrgentAlert', () => {
  it('chọn mức độ cao nhất dù cũ hơn', () => {
    const alerts = [
      buildAlert('medium', 'MEDIUM', '2026-10-30T10:00:00.000Z'),
      buildAlert('critical', 'CRITICAL', '2026-10-30T08:00:00.000Z'),
    ]
    expect(pickMostUrgentAlert(alerts)?._id).toBe('critical')
  })

  it('cùng mức độ thì chọn cảnh báo mới nhất', () => {
    const alerts = [
      buildAlert('older', 'HIGH', '2026-10-30T08:00:00.000Z'),
      buildAlert('newer', 'HIGH', '2026-10-30T09:00:00.000Z'),
    ]
    expect(pickMostUrgentAlert(alerts)?._id).toBe('newer')
  })

  it('không có cảnh báo thì null', () => {
    expect(pickMostUrgentAlert([])).toBeNull()
  })
})

describe('getAlertHeadline', () => {
  const breachAlert = (breaches: unknown[]): Alert => ({
    ...buildAlert('breach', 'HIGH', '2026-10-30T10:00:00.000Z'),
    title: 'Vượt ngưỡng tại Tầng 1',
    metadata: { breaches },
  })

  it('ghép tên chỉ số, nơi xảy ra, giá trị và ngưỡng', () => {
    const alert = breachAlert([{ metric: 'temperature', value: 36.2, limit: 35, direction: 'above' }])
    expect(getAlertHeadline(alert, 'Tầng 1')).toBe('Nhiệt độ Tầng 1: 36.2°C (Vượt ngưỡng 35°C)')
  })

  it('dưới ngưỡng và nhiều chỉ số thì ghi số chỉ số còn lại', () => {
    const alert = breachAlert([
      { metric: 'humidity', value: 60, limit: 75, direction: 'below' },
      { metric: 'co2_ppm', value: 1600, limit: 1500, direction: 'above' },
    ])
    expect(getAlertHeadline(alert)).toBe('Độ ẩm: 60% (Dưới ngưỡng 75%) +1 chỉ số')
  })

  it('không có số liệu ngưỡng thì dùng tiêu đề', () => {
    expect(getAlertHeadline(breachAlert([]))).toBe('Vượt ngưỡng tại Tầng 1')
  })
})

describe('getHighestSeverity', () => {
  it('lấy mức cao nhất, rỗng thì null', () => {
    const alerts = [buildAlert('a', 'LOW', '2026-10-30T01:00:00.000Z'), buildAlert('b', 'HIGH', '2026-10-29T01:00:00.000Z')]
    expect(getHighestSeverity(alerts)).toBe('HIGH')
    expect(getHighestSeverity([])).toBeNull()
  })
})

describe('getForecastMinutesAhead', () => {
  it('lấy mốc sớm nhất của đúng chỉ số, bỏ metadata sai dạng', () => {
    const forecast = (minutesAhead: unknown, metric: string): Alert => ({
      ...buildAlert(`f-${String(minutesAhead)}`, 'LOW', '2026-10-30T01:00:00.000Z'),
      type: 'FORECAST_BREACH',
      metadata: { predicted: { metric, minutes_ahead: minutesAhead } },
    })
    const alerts = [forecast(40, 'humidity'), forecast(25, 'humidity'), forecast(10, 'temperature'), forecast('x', 'humidity')]
    expect(getForecastMinutesAhead(alerts, 'humidity')).toBe(25)
    expect(getForecastMinutesAhead(alerts, 'temperature')).toBe(10)
    expect(getForecastMinutesAhead([buildAlert('a', 'LOW', '2026-10-30T01:00:00.000Z')], 'humidity')).toBeNull()
  })
})

describe('getPumpOnBlockingAlerts', () => {
  it('chỉ lấy cảnh báo cảm biến hỏng và phun sương không hiệu quả (ENV-FR-016)', () => {
    const sensorFault: Alert = { ...buildAlert('s', 'MEDIUM', '2026-10-30T01:00:00.000Z'), type: 'SENSOR_FAULT' }
    const breach = buildAlert('t', 'HIGH', '2026-10-30T01:00:00.000Z')
    expect(getPumpOnBlockingAlerts([sensorFault, breach]).map(alert => alert._id)).toEqual(['s'])
  })

  it('tính cả cảnh báo đã xác nhận (vẫn đang mở, §6.1), bỏ cảnh báo đã tự hết', () => {
    const base = buildAlert('x', 'MEDIUM', '2026-10-30T01:00:00.000Z')
    const acknowledged: Alert = { ...base, _id: 'ack', type: 'MISTING_INEFFECTIVE', status: 'ACKNOWLEDGED' }
    const resolved: Alert = { ...base, _id: 'done', type: 'SENSOR_FAULT', status: 'RESOLVED' }
    const busFailure: Alert = { ...base, _id: 'bus', type: 'RS485_BUS_FAILURE', status: 'ACTIVE' }
    expect(getPumpOnBlockingAlerts([acknowledged, resolved, busFailure]).map(alert => alert._id)).toEqual(['ack', 'bus'])
  })
})

describe('parseConfirmationAlerts', () => {
  it('đọc danh sách cảnh báo trong error.details của 409 CONFIRMATION_REQUIRED, bỏ phần tử sai dạng', () => {
    const details = [
      { _id: 'a', type: 'SENSOR_FAULT', title: 'Cảm biến lỗi', created_at: '2026-11-03T00:00:00.000Z' },
      { _id: 'b', type: 'MISTING_INEFFECTIVE' },
      { type: 'SENSOR_FAULT' },
      'x',
    ]
    expect(parseConfirmationAlerts(details)).toEqual([
      { _id: 'a', type: 'SENSOR_FAULT', title: 'Cảm biến lỗi' },
      { _id: 'b', type: 'MISTING_INEFFECTIVE', title: '' },
    ])
  })

  it('details không phải mảng thì rỗng', () => {
    expect(parseConfirmationAlerts({})).toEqual([])
    expect(parseConfirmationAlerts(undefined)).toEqual([])
  })
})

describe('getSensitivityNote', () => {
  const stat = (type: VerdictStat['type'], confirmed: number, rejected: number): VerdictStat => ({
    type,
    confirmed,
    rejected,
    pending: 0,
    confirmedPct: null,
  })

  it('chưa có kết luận nào', () => {
    expect(getSensitivityNote([])).toEqual({ kind: 'noVerdicts' })
    expect(getSensitivityNote([stat('NOISE_ANOMALY', 0, 0)])).toEqual({ kind: 'noVerdicts' })
  })

  it('mọi cảnh báo đều được xác nhận đúng', () => {
    expect(getSensitivityNote([stat('NOISE_ANOMALY', 3, 0), stat('SENSOR_ANOMALY', 2, 0)])).toEqual({ kind: 'allConfirmed', total: 5 })
  })

  it('chọn loại có tỷ lệ báo động giả cao nhất', () => {
    expect(getSensitivityNote([stat('NOISE_ANOMALY', 1, 3), stat('SENSOR_ANOMALY', 1, 1)])).toEqual({
      kind: 'falseAlarms',
      type: 'NOISE_ANOMALY',
      rejected: 3,
      total: 4,
      percent: 75,
    })
  })
})
