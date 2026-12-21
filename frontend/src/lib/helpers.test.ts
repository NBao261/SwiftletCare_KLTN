import { describe, expect, it } from 'vitest'
import { formatRelativeTime, formatDuration, lastPage, alertSensorText, localizeAlertTitle, localizeWorkOrderTitle, versionLabel, vnDayLabel } from '@/lib/helpers'
import { formatRelative } from '@/lib/i18n'

describe('formatRelativeTime', () => {
  const now = Date.parse('2026-09-22T12:00:00Z')
  it('picks the largest fitting unit', () => {
    expect(formatRelativeTime('2026-09-22T11:55:00Z', now)).toBe('5 phút trước')
    expect(formatRelativeTime('2026-09-22T09:00:00Z', now)).toBe('3 giờ trước')
  })

  it('mốc vài giây sau đồng hồ máy (máy chậm hơn máy chủ) là "bây giờ", không phải "sau … nữa"', () => {
    expect(formatRelativeTime('2026-09-22T12:00:03Z', now)).toBe('bây giờ')
  })
})

describe('formatDuration', () => {
  const MIN = 60_000
  it('chính xác tới phút, 2 đơn vị lớn nhất, bỏ dấu âm', () => {
    expect(formatDuration(30_000)).toBe('dưới 1 phút')
    expect(formatDuration(45 * MIN)).toBe('45 phút')
    expect(formatDuration(-(3 * 60 + 20) * MIN)).toBe('3 giờ 20 phút')
    expect(formatDuration(2 * 60 * MIN)).toBe('2 giờ')
    expect(formatDuration((28 * 60 + 59) * MIN)).toBe('1 ngày 4 giờ')
    expect(formatDuration(48 * 60 * MIN)).toBe('2 ngày')
  })
})

describe('lastPage', () => {
  it('trang cuối còn dữ liệu, ít nhất là trang 1', () => {
    expect(lastPage(0, 10)).toBe(1)
    expect(lastPage(10, 10)).toBe(1)
    expect(lastPage(11, 10)).toBe(2)
    expect(lastPage(20, 10)).toBe(2)
  })
})

describe('localizeAlertTitle', () => {
  it('đổi tên loại của tiêu đề "{loại} tại {nơi}" sang EN, giữ tên nơi', () => {
    const alert = { type: 'MISTING_INEFFECTIVE' as const, title: 'Phun sương không hiệu quả tại Tầng 1' }
    expect(localizeAlertTitle(alert, 'vi')).toBe('Phun sương không hiệu quả tại Tầng 1')
    expect(localizeAlertTitle(alert, 'en')).toBe('Misting ineffective at Tầng 1')
  })

  it('giữ nguyên tiêu đề khác mẫu', () => {
    const alert = { type: 'FORECAST_BREACH' as const, title: 'Nhiệt độ tại Tầng 1 có thể sắp vượt ngưỡng' }
    expect(localizeAlertTitle(alert, 'en')).toBe(alert.title)
  })
})

describe('localizeWorkOrderTitle', () => {
  it('đổi "Sửa chữa:" và tiêu đề cảnh báo đi kèm sang EN', () => {
    const repair = { title: 'Sửa chữa: Lỗi cảm biến tại Tầng 1', alert_type: 'SENSOR_FAULT' }
    expect(localizeWorkOrderTitle(repair, 'en')).toBe('Repair: Sensor fault at Tầng 1')
    expect(localizeWorkOrderTitle(repair, 'vi')).toBe(repair.title)
    expect(localizeWorkOrderTitle({ title: 'Sửa chữa: Béc phun số 3', alert_type: null }, 'en')).toBe('Repair: Béc phun số 3')
    expect(localizeWorkOrderTitle({ title: 'Thay quạt hút', alert_type: null }, 'en')).toBe('Thay quạt hút')
  })
})

describe('alertSensorText', () => {
  it('nêu cảm biến không trả lời của SENSOR_FAULT và RS485_BUS_FAILURE', () => {
    expect(alertSensorText({ type: 'SENSOR_FAULT', details: { sensors: ['co2', 'nh3'] } })).toBe('Cảm biến không phản hồi: CO2, NH3')
    expect(alertSensorText({ type: 'RS485_BUS_FAILURE', details: { sensors: ['temperature', 'humidity'] } }))
      .toBe('Cảm biến không phản hồi: Nhiệt độ, Độ ẩm')
  })

  it('không có câu khi firmware cũ không gửi danh sách hoặc loại cảnh báo khác', () => {
    expect(alertSensorText({ type: 'SENSOR_FAULT', details: null })).toBeUndefined()
    expect(alertSensorText({ type: 'SENSOR_FAULT', details: { sensors: [] } })).toBeUndefined()
    expect(alertSensorText({ type: 'THRESHOLD_BREACH', details: { sensors: ['co2'] } })).toBeUndefined()
  })
})

describe('versionLabel', () => {
  it('prefixes a numeric firmware version and keeps a model name', () => {
    expect(versionLabel('2.4.11')).toBe('v2.4.11')
    expect(versionLabel('yolov8n-swiftlet-v2')).toBe('yolov8n-swiftlet-v2')
  })
})

describe('vnDayLabel', () => {
  it('đi theo ngày lịch giờ VN: tối qua chưa đủ 24 giờ vẫn là hôm qua', () => {
    // 07:44 ngày 11/12 giờ VN xem cảnh báo 20:15 ngày 10/12
    const now = new Date('2026-12-11T00:44:00Z')
    expect(vnDayLabel('2026-12-10T13:15:00Z', now)).toBe('Hôm qua')
    expect(vnDayLabel('2026-12-10T17:00:00Z', now)).toBe('Hôm nay')
  })
})

describe('formatRelative', () => {
  const now = Date.parse('2026-09-22T12:00:00Z')
  it('mốc ở tương lai vì đồng hồ máy chậm là "bây giờ"; mốc đã qua giữ "… trước"', () => {
    expect(formatRelative('2026-09-22T12:00:03Z', 'vi', now)).toBe('bây giờ')
    expect(formatRelative('2026-09-22T12:00:03Z', 'en', now)).toBe('now')
    expect(formatRelative('2026-09-22T11:59:30Z', 'vi', now)).toBe('30 giây trước')
  })
})
