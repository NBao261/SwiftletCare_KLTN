import { describe, expect, it } from '@jest/globals'
import {
  formatSpeakerWindows,
  getSdFileName,
  getSpeakerWindowsError,
  parseSpeakerVolume,
  SPEAKER_END_HOURS,
  SPEAKER_START_HOURS,
} from '@/utils/speakerSchedule.utils'

describe('getSpeakerWindowsError', () => {
  it('1 hoặc 2 khung, bắt đầu trước kết thúc thì hợp lệ', () => {
    expect(getSpeakerWindowsError([{ start: '05:00', end: '07:00' }])).toBeNull()
    expect(getSpeakerWindowsError([{ start: '05:00', end: '07:00' }, { start: '17:00', end: '24:00' }])).toBeNull()
  })

  it('không có khung, quá 2 khung, hoặc bắt đầu không trước kết thúc thì báo lỗi', () => {
    expect(getSpeakerWindowsError([])).not.toBeNull()
    expect(
      getSpeakerWindowsError([
        { start: '01:00', end: '02:00' },
        { start: '03:00', end: '04:00' },
        { start: '05:00', end: '06:00' },
      ]),
    ).not.toBeNull()
    expect(getSpeakerWindowsError([{ start: '05:00', end: '07:00' }, { start: '19:00', end: '17:00' }])).toBe(
      'Khung 2: giờ bắt đầu phải trước giờ kết thúc',
    )
    expect(getSpeakerWindowsError([{ start: '07:00', end: '07:00' }])).not.toBeNull()
  })
})

describe('parseSpeakerVolume', () => {
  it('nhận số nguyên 0–30', () => {
    expect(parseSpeakerVolume('0')).toBe(0)
    expect(parseSpeakerVolume(' 30 ')).toBe(30)
  })

  it('số lẻ, âm, quá 30 hoặc chữ thì null', () => {
    expect(parseSpeakerVolume('31')).toBeNull()
    expect(parseSpeakerVolume('2.5')).toBeNull()
    expect(parseSpeakerVolume('-1')).toBeNull()
    expect(parseSpeakerVolume('')).toBeNull()
    expect(parseSpeakerVolume('abc')).toBeNull()
  })
})

describe('giờ và tên file', () => {
  it('giờ bắt đầu 00:00–23:00, giờ kết thúc 01:00–24:00', () => {
    expect(SPEAKER_START_HOURS[0]).toBe('00:00')
    expect(SPEAKER_START_HOURS).toHaveLength(24)
    expect(SPEAKER_END_HOURS[23]).toBe('24:00')
  })

  it('tên file trên thẻ SD theo số thứ tự', () => {
    expect(getSdFileName(2)).toBe('0002.mp3')
    expect(getSdFileName(123)).toBe('0123.mp3')
  })

  it('khung giờ trên một dòng', () => {
    expect(formatSpeakerWindows([{ start: '05:00', end: '07:00' }, { start: '17:00', end: '19:00' }])).toBe(
      '05:00–07:00 · 17:00–19:00',
    )
  })
})
