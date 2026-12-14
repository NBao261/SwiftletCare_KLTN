import { describe, expect, it } from '@jest/globals'
import {
  formatComparisonValue,
  getComparisonLastDay,
  getComparisonOrderLabel,
  getComparisonSortSelection,
  isComparisonWarning,
} from '@/utils/houseComparison.utils'

describe('getComparisonSortSelection', () => {
  it('chọn lại tiêu chí đang sắp thì giữ chiều', () => {
    expect(getComparisonSortSelection({ sort: 'energy_kwh', order: 'asc' }, 'energy_kwh')).toEqual({
      sort: 'energy_kwh',
      order: 'asc',
    })
  })
  it('tiêu chí mới: tên A → Z, số liệu cao → thấp', () => {
    expect(getComparisonSortSelection({ sort: 'energy_kwh', order: 'asc' }, 'name')).toEqual({ sort: 'name', order: 'asc' })
    expect(getComparisonSortSelection({ sort: 'name', order: 'asc' }, 'alerts_open')).toEqual({
      sort: 'alerts_open',
      order: 'desc',
    })
  })
})

describe('getComparisonOrderLabel', () => {
  it('ghi chiều bằng chữ: tên theo chữ cái, số liệu theo cao thấp', () => {
    expect(getComparisonOrderLabel('name', 'asc')).toBe('A → Z')
    expect(getComparisonOrderLabel('name', 'desc')).toBe('Z → A')
    expect(getComparisonOrderLabel('energy_kwh', 'desc')).toBe('Cao → thấp')
    expect(getComparisonOrderLabel('energy_kwh', 'asc')).toBe('Thấp → cao')
  })
})

describe('formatComparisonValue', () => {
  it('chưa có số thì "_"', () => {
    expect(formatComparisonValue('time_in_range_pct', null)).toBe('_')
    expect(formatComparisonValue('last_cycle_yield_g', null)).toBe('_')
  })
  it('phần trăm, xu hướng có dấu, phút, kWh, kg', () => {
    expect(formatComparisonValue('time_in_range_pct', 87.25)).toBe('87,3%')
    expect(formatComparisonValue('flock_trend_pct', 4.2)).toBe('+4,2%')
    expect(formatComparisonValue('flock_trend_pct', -3)).toBe('-3,0%')
    expect(formatComparisonValue('flock_trend_pct', 0)).toBe('0,0%')
    expect(formatComparisonValue('alerts_raised', 1200)).toBe('1.200')
    expect(formatComparisonValue('mttr_min', 42.6)).toBe('43 phút')
    expect(formatComparisonValue('energy_kwh', 12.34)).toBe('12,3 kWh')
    expect(formatComparisonValue('last_cycle_yield_g', 2500)).toBe('2,50 kg')
  })
})

describe('isComparisonWarning', () => {
  it('đàn giảm và cảnh báo còn mở thì tô cam', () => {
    expect(isComparisonWarning('flock_trend_pct', -0.5)).toBe(true)
    expect(isComparisonWarning('flock_trend_pct', 2)).toBe(false)
    expect(isComparisonWarning('alerts_open', 1)).toBe(true)
    expect(isComparisonWarning('alerts_open', 0)).toBe(false)
    expect(isComparisonWarning('alerts_raised', 9)).toBe(false)
    expect(isComparisonWarning('flock_trend_pct', null)).toBe(false)
  })
})

describe('getComparisonLastDay', () => {
  it('mốc cuối không gồm: lùi 1 ms về ngày trước', () => {
    expect(getComparisonLastDay('2026-12-01T00:00:00.000Z')).toBe('2026-11-30T23:59:59.999Z')
  })
})
