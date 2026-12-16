import { describe, expect, it } from '@jest/globals'
import { getNewPasswordError, isValidClockTime, isValidEmail } from '@/utils/validation.utils'

describe('isValidEmail', () => {
  it('nhận email đúng dạng, bỏ khoảng trắng hai đầu', () => {
    expect(isValidEmail('owner@swiftletcare.dev')).toBe(true)
    expect(isValidEmail('  owner@swiftletcare.dev ')).toBe(true)
  })

  it('từ chối thiếu @ hoặc thiếu tên miền', () => {
    expect(isValidEmail('owner.swiftletcare.dev')).toBe(false)
    expect(isValidEmail('owner@')).toBe(false)
    expect(isValidEmail('')).toBe(false)
  })
})

describe('getNewPasswordError', () => {
  it('đúng luật backend: từ 8 đến 72 ký tự', () => {
    expect(getNewPasswordError('a'.repeat(7))).toBe('Tối thiểu 8 ký tự')
    expect(getNewPasswordError('a'.repeat(8))).toBeNull()
    expect(getNewPasswordError('a'.repeat(72))).toBeNull()
    expect(getNewPasswordError('a'.repeat(73))).toBe('Tối đa 72 ký tự')
  })
})

describe('isValidClockTime', () => {
  it('nhận HH:MM 24 giờ, từ chối giờ sai dạng', () => {
    expect(isValidClockTime('22:00')).toBe(true)
    expect(isValidClockTime('06:30')).toBe(true)
    expect(isValidClockTime('24:00')).toBe(false)
    expect(isValidClockTime('6:00')).toBe(false)
  })
})
