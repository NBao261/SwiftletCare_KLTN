import { describe, expect, it } from 'vitest'
import { formatRelativeTime, formatDuration, lastPage, localizeAlertTitle } from '@/lib/helpers'

describe('formatRelativeTime', () => {
  const now = Date.parse('2026-09-22T12:00:00Z')
  it('picks the largest fitting unit', () => {
    expect(formatRelativeTime('2026-09-22T11:55:00Z', now)).toBe('5 phút trước')
    expect(formatRelativeTime('2026-09-22T09:00:00Z', now)).toBe('3 giờ trước')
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
