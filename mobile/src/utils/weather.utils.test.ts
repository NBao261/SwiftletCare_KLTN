import { describe, expect, it } from '@jest/globals'
import type { CurrentWeather } from '@/types'
import { describeWeather, getRainfallText, getWeatherDetails } from '@/utils/weather.utils'

function buildWeather(overrides: Partial<CurrentWeather> = {}): CurrentWeather {
  return {
    observed_at: '2026-12-01T03:00:00.000Z',
    condition: 'CLEAR',
    is_raining: false,
    is_day: true,
    temperature_c: 28.46,
    humidity_pct: 79.6,
    precipitation_mm: 0,
    cloud_cover_pct: 10,
    ...overrides,
  }
}

describe('describeWeather', () => {
  it('trời quang: ban ngày là nắng, ban đêm là trời quang', () => {
    expect(describeWeather({ condition: 'CLEAR', is_day: true })).toEqual({ label: 'Đang nắng', icon: 'sun' })
    expect(describeWeather({ condition: 'CLEAR', is_day: false })).toEqual({ label: 'Trời quang', icon: 'moon' })
  })
  it('mưa dông và tình trạng lạ', () => {
    expect(describeWeather({ condition: 'THUNDERSTORM', is_day: true }).icon).toBe('storm')
    expect(describeWeather({ condition: 'OTHER', is_day: true }).label).toBe('Chưa rõ tình trạng trời')
  })
})

describe('getRainfallText', () => {
  it('chỉ khi đang mưa và có lượng mưa', () => {
    expect(getRainfallText({ is_raining: true, precipitation_mm: 0.7 })).toBe('Mưa 0,7 mm')
    expect(getRainfallText({ is_raining: true, precipitation_mm: 0 })).toBeNull()
    expect(getRainfallText({ is_raining: false, precipitation_mm: 2 })).toBeNull()
    expect(getRainfallText({ is_raining: true, precipitation_mm: null })).toBeNull()
  })
})

describe('getWeatherDetails', () => {
  it('nhiệt độ, độ ẩm, lượng mưa; thiếu số nào bỏ số đó', () => {
    expect(getWeatherDetails(buildWeather())).toEqual(['28,5 °C', 'Độ ẩm ngoài trời 80 %'])
    expect(
      getWeatherDetails(buildWeather({ temperature_c: null, is_raining: true, precipitation_mm: 1.2 })),
    ).toEqual(['Độ ẩm ngoài trời 80 %', 'Mưa 1,2 mm'])
  })
})
