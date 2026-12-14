import { describe, expect, it } from '@jest/globals'
import {
  getExpertSettingsPlace,
  getSettingsSectionId,
  getExpertOwnedNote,
  joinFooterNotes,
  isHouseSectionKind,
  parseSettingsSectionKind,
} from '@/utils/settingsSection.utils'

describe('getSettingsSectionId', () => {
  it('mục theo tầng kèm id zone, mức giảm tỷ lệ về tổ thuộc cả nhà', () => {
    expect(getSettingsSectionId('thresholds', 'zone-1')).toBe('thresholds:zone-1')
    expect(getSettingsSectionId('detection', 'zone-2')).toBe('detection:zone-2')
    expect(getSettingsSectionId('bird-count', 'zone-1')).toBe('bird-count-tuning')
  })

  it('giai đoạn nhà thuộc cả nhà nên không kèm id zone', () => {
    expect(getSettingsSectionId('stage', 'zone-1')).toBe('house-stage')
  })
})

describe('isHouseSectionKind', () => {
  it('mức giảm tỷ lệ về tổ và giai đoạn thuộc cả nhà, ngưỡng thuộc từng tầng', () => {
    expect(isHouseSectionKind('bird-count')).toBe(true)
    expect(isHouseSectionKind('stage')).toBe(true)
    expect(isHouseSectionKind('thresholds')).toBe(false)
  })
})

describe('parseSettingsSectionKind', () => {
  it('nhận đúng tên mục, giá trị lạ hoặc thiếu thì null', () => {
    expect(parseSettingsSectionKind('fuzzy')).toBe('fuzzy')
    expect(parseSettingsSectionKind('stage')).toBe('stage')
    expect(parseSettingsSectionKind('relay')).toBeNull()
    expect(parseSettingsSectionKind(undefined)).toBeNull()
  })
})

describe('getExpertOwnedNote', () => {
  it('chủ trại thấy dòng chỉ xem ở mọi farm, farm chưa có chuyên gia ghi giá trị giữ nguyên (Report 3 4.10.0)', () => {
    expect(getExpertOwnedNote('FARM_OWNER', true)).toBe('Chuyên gia của farm chỉnh mục này')
    expect(getExpertOwnedNote('FARM_OWNER', false)).toBe('Chỉ chuyên gia chỉnh mục này. Farm chưa có chuyên gia nên giá trị giữ nguyên')
    expect(getExpertOwnedNote('DOMAIN_EXPERT', true)).toBeNull()
  })

  it('chưa biết farm có chuyên gia hay không thì không ghi gì', () => {
    expect(getExpertOwnedNote('FARM_OWNER', undefined)).toBeNull()
    expect(getExpertOwnedNote(undefined, true)).toBeNull()
  })
})

describe('joinFooterNotes', () => {
  it('ghép các dòng có chữ, bỏ dòng trống; không còn dòng nào thì undefined', () => {
    expect(joinFooterNotes('Một', null, 'Hai')).toBe('Một\nHai')
    expect(joinFooterNotes(null, undefined)).toBeUndefined()
  })
})

describe('getExpertSettingsPlace', () => {
  it('mục của cả nhà ở tab Toàn nhà, mục theo tầng ở tab Theo khu vực', () => {
    expect(getExpertSettingsPlace('stage')).toEqual({ tab: 'house', group: 'house-operation' })
    expect(getExpertSettingsPlace('bird-count')).toEqual({ tab: 'house', group: 'house-operation' })
    expect(getExpertSettingsPlace('counting-schedule')).toEqual({ tab: 'house', group: 'house-schedule' })
    expect(getExpertSettingsPlace('thresholds')).toEqual({ tab: 'zone', group: 'zone-control' })
    expect(getExpertSettingsPlace('detection')).toEqual({ tab: 'zone', group: 'zone-ai' })
  })
})
