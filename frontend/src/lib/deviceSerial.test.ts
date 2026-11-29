import { describe, expect, it } from 'vitest'
import { nextDeviceId, suggestDeviceId } from '@/lib/deviceSerial'

describe('mã đề xuất ở trạm nạp USB', () => {
  it('đề xuất mã từ 3 byte cuối của MAC', () => {
    expect(suggestDeviceId('A1B2C3D4E5F6')).toBe('ctl-d4e5f6')
    // Bo của mục đã thu hồi: mã kế tiếp, không trùng mã cũ còn trong kho
    expect(nextDeviceId('ctl-d4e5f6')).toBe('ctl-d4e5f6-2')
    expect(nextDeviceId('ctl-d4e5f6-2')).toBe('ctl-d4e5f6-3')
    expect(nextDeviceId('node-1')).toBe('node-1-2')
    // Đuôi MAC toàn số không phải bộ đếm: không đề xuất mã mặc định của chip khác
    expect(nextDeviceId('ctl-123456')).toBe('ctl-123456-2')
    expect(nextDeviceId('x'.repeat(40))).toHaveLength(40)
  })
})
