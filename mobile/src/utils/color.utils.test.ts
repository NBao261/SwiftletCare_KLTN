import { describe, expect, it } from '@jest/globals'
import { splitHexAlpha } from '@/utils/color.utils'

describe('splitHexAlpha', () => {
  it('tách mã 8 chữ số thành màu và độ mờ', () => {
    expect(splitHexAlpha('#0B0B0C2E')).toEqual({ color: '#0B0B0C', opacity: 0x2e / 255 })
  })

  it('mã 8 chữ số có độ mờ 0', () => {
    expect(splitHexAlpha('#0B0B0C00')).toEqual({ color: '#0B0B0C', opacity: 0 })
  })

  it('mã 6 chữ số giữ độ mờ 1', () => {
    expect(splitHexAlpha('#C3FD47')).toEqual({ color: '#C3FD47', opacity: 1 })
  })

  it('chuỗi không phải mã hex trả nguyên', () => {
    expect(splitHexAlpha('transparent')).toEqual({ color: 'transparent', opacity: 1 })
  })
})
