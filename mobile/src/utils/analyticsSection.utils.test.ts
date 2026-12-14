import { describe, expect, it } from '@jest/globals'
import {
  fitRangeToSection,
  getGroupEntrySection,
  getGroupLabel,
  getSectionGroup,
  getVisibleSections,
  isAnalyticsSection,
  isSectionVisible,
} from '@/utils/analyticsSection.utils'

const OWNER = { isExpert: false, canViewReports: true, canCompareHouses: true, canViewSuggestion: true }
const EXPERT = { isExpert: true, canViewReports: true, canCompareHouses: true, canViewSuggestion: true }
const TECHNICIAN = { isExpert: false, canViewReports: true, canCompareHouses: false, canViewSuggestion: false }

describe('getVisibleSections', () => {
  it('nhóm Môi trường giống web, thêm Đàn chim ở cuối', () => {
    expect(getVisibleSections('env', OWNER).map(section => section.id)).toEqual([
      'env',
      'forecast',
      'compare',
      'correlation',
      'birds',
    ])
  })
  it('Kiểm chứng chỉ chuyên gia thấy, đứng đầu nhóm Vận hành', () => {
    expect(getVisibleSections('ops', EXPERT)[0].id).toBe('verdicts')
    expect(getVisibleSections('ops', OWNER).map(section => section.id)).not.toContain('verdicts')
  })
  it('kỹ thuật viên không có So sánh nhà, nhóm thứ ba chỉ còn Sản lượng', () => {
    expect(getVisibleSections('houses', TECHNICIAN).map(section => section.id)).toEqual(['harvest'])
    expect(getGroupLabel('houses', TECHNICIAN)).toBe('Sản lượng')
    expect(getGroupLabel('houses', OWNER)).toBe('So sánh nhà')
    expect(getGroupLabel('ops', OWNER)).toBe('Thiết bị')
  })
})

describe('getGroupEntrySection', () => {
  it('mở mục xem lần trước nếu còn thấy, không thì mục đầu', () => {
    expect(getGroupEntrySection('ops', OWNER, 'energy')).toBe('energy')
    expect(getGroupEntrySection('ops', OWNER, 'verdicts')).toBe('reports')
    expect(getGroupEntrySection('houses', TECHNICIAN, undefined)).toBe('harvest')
  })
})

describe('section helpers', () => {
  it('nhận id cũ của lối tắt và trả đúng nhóm', () => {
    expect(isAnalyticsSection('reports')).toBe(true)
    expect(isAnalyticsSection('kpi')).toBe(false)
    expect(getSectionGroup('birds')).toBe('env')
    expect(getSectionGroup('harvest')).toBe('houses')
    expect(getSectionGroup('control')).toBe('ops')
  })
  it('mục bị khoá theo quyền', () => {
    expect(isSectionVisible('houses', TECHNICIAN)).toBe(false)
    expect(isSectionVisible('tuning', TECHNICIAN)).toBe(false)
    expect(isSectionVisible('verdicts', EXPERT)).toBe(true)
  })
})

describe('fitRangeToSection', () => {
  it('giữ khoảng có trong mục, đổi khoảng không có sang khoảng đầu của mục', () => {
    expect(fitRangeToSection('1h', 'env')).toBe('1h')
    expect(fitRangeToSection('1h', 'common')).toBe('24h')
    expect(fitRangeToSection('24h', 'days')).toBe('7d')
    expect(fitRangeToSection('30d', 'days')).toBe('30d')
    expect(fitRangeToSection('6h', null)).toBe('6h')
  })
})
