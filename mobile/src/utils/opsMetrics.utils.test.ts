import { describe, expect, it } from '@jest/globals'
import type { OpsMetrics } from '@/types'
import { buildOpsMetricItems, getOpsMetricsRange } from '@/utils/opsMetrics.utils'

function buildMetrics(overrides: Partial<OpsMetrics> = {}): OpsMetrics {
  return {
    from: '2026-11-13T00:00:00.000Z',
    to: '2026-12-13T00:00:00.000Z',
    target_ack_min: 15,
    overall: { alerts: 12, mtta_min: 8.3, mttr_min: 95, acknowledged_within_target_pct: 83 },
    by_house: [],
    by_technician: [],
    on_time_maintenance_rate: 75,
    ...overrides,
  }
}

describe('getOpsMetricsRange', () => {
  it('lấy 30 ngày tính tới mốc mở màn', () => {
    expect(getOpsMetricsRange(Date.parse('2026-12-13T08:00:00.000Z'))).toEqual({
      from: '2026-11-13T08:00:00.000Z',
      to: '2026-12-13T08:00:00.000Z',
    })
  })
})

describe('buildOpsMetricItems', () => {
  it('ghi phút 1 chữ số lẻ, tỷ lệ xác nhận trong mục tiêu và số phiếu chưa đóng', () => {
    expect(buildOpsMetricItems(buildMetrics(), 4)).toEqual([
      { label: 'Thời gian xác nhận trung bình', value: '8,3', unit: 'phút', sub: '83% xác nhận trong 15 phút' },
      { label: 'Thời gian xử lý trung bình', value: '95,0', unit: 'phút', sub: '12 cảnh báo' },
      { label: 'Bảo trì đúng hạn', value: '75%', sub: undefined },
      { label: 'Phiếu công việc chưa đóng', value: '4' },
    ])
  })

  it('không có mẫu thì "_" không đơn vị, dòng phụ là số cảnh báo', () => {
    const items = buildOpsMetricItems(
      buildMetrics({
        overall: { alerts: 0, mtta_min: null, mttr_min: null, acknowledged_within_target_pct: null },
        on_time_maintenance_rate: null,
      }),
      undefined,
    )
    expect(items[0]).toEqual({ label: 'Thời gian xác nhận trung bình', value: '_', sub: '0 cảnh báo' })
    expect(items[1]).toEqual({ label: 'Thời gian xử lý trung bình', value: '_', sub: '0 cảnh báo' })
    expect(items[2]).toEqual({ label: 'Bảo trì đúng hạn', value: '_', sub: 'Chưa có phiếu bảo trì nào tới hạn' })
    expect(items[3]).toEqual({ label: 'Phiếu công việc chưa đóng', value: '_' })
  })
})
