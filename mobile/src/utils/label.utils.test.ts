import { describe, expect, it } from '@jest/globals'
import type { ParameterReviewGroup } from '@/types'
import { getAlertVerdictLabel, getParameterReviewGroupLabel, getVerdictTabLabel } from '@/utils/label.utils'

describe('getParameterReviewGroupLabel', () => {
  it('đủ 7 nhóm của backend (BR-22), không nhóm nào hiện mã thô', () => {
    const groups: ParameterReviewGroup[] = [
      'thresholds',
      'fuzzy',
      'detection',
      'return_rate_drop',
      'health_levels',
      'counting_schedule',
      'counting_ring',
    ]
    expect(groups.map(getParameterReviewGroupLabel)).toEqual([
      'Ngưỡng',
      'Hệ số điều khiển',
      'Tham số phát hiện',
      'Mức giảm tỷ lệ về tổ',
      'Mức chỉ số sức khỏe',
      'Lịch đếm chim',
      'Vòng đếm',
    ])
  })
})

describe('nhãn kết luận của cảnh báo suy luận', () => {
  it('tab chờ ghi "Chờ duyệt" (user, 05/12/2026), các tab khác giữ chữ như web', () => {
    expect(getVerdictTabLabel('pending')).toBe('Chờ duyệt')
    expect(getVerdictTabLabel('any')).toBe('Tất cả')
    expect(getVerdictTabLabel('confirmed')).toBe('Đã xác nhận')
    expect(getVerdictTabLabel('rejected')).toBe('Đã bác bỏ')
  })

  it('hàng cảnh báo chưa có kết luận vẫn ghi "Chờ kiểm chứng"', () => {
    expect(getAlertVerdictLabel(undefined)).toBe('Chờ kiểm chứng')
    expect(getAlertVerdictLabel({ result: 'CONFIRMED' })).toBe('Đã xác nhận')
    expect(getAlertVerdictLabel({ result: 'REJECTED' })).toBe('Đã bác bỏ')
  })
})
