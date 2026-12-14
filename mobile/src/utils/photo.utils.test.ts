import { describe, expect, it } from '@jest/globals'
import { getFittedPhotoSize } from '@/utils/photo.utils'

const frame = { width: 300, height: 600 }

describe('getFittedPhotoSize', () => {
  it('ảnh ngang chạm hai mép trái phải', () => {
    expect(getFittedPhotoSize(2, frame)).toEqual({ width: 300, height: 150 })
  })

  it('ảnh dọc cao thì chạm mép trên dưới, không vượt khung', () => {
    expect(getFittedPhotoSize(0.25, frame)).toEqual({ width: 150, height: 600 })
  })

  it('chưa biết tỉ lệ thì là ô vuông', () => {
    expect(getFittedPhotoSize(null, frame)).toEqual({ width: 300, height: 300 })
    expect(getFittedPhotoSize(0, frame)).toEqual({ width: 300, height: 300 })
  })
})
