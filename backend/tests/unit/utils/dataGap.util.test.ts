import { coveredMs, missingMs } from '@/utils/dataGap.util'

const S = 10_000

describe('missingMs', () => {
  it('mẫu đều 10 s, lệch nhịp vài giây: không mất gì', () => {
    expect(missingMs([0, 10_000, 21_000, 30_000, 41_000], 0, 50_000, 30_000)).toBe(0)
  })

  it('chỉ khoảng trống dài hơn ngưỡng mới tính, tính cả khoảng đó', () => {
    expect(missingMs([0, 10_000, 100_000, 110_000], 0, 120_000, 30_000)).toBe(90_000)
  })

  it('tính đầu và cuối kỳ; không có mẫu nào là mất cả kỳ', () => {
    expect(missingMs([60_000], 0, 120_000, 30_000)).toBe(120_000)
    expect(missingMs([], 0, 120_000, 30_000)).toBe(120_000)
    expect(missingMs([20_000], 0, 40_000, 30_000)).toBe(0)
  })
})

describe('coveredMs', () => {
  it('cắt theo kỳ và gộp các khoảng chồng nhau', () => {
    expect(coveredMs([{ start: -5 * S, end: 2 * S }, { start: S, end: 3 * S }, { start: 5 * S, end: 6 * S }], 0, 10 * S)).toBe(4 * S)
    expect(coveredMs([{ start: 0, end: 10 * S }, { start: 2 * S, end: 3 * S }], 0, 10 * S)).toBe(10 * S)
    expect(coveredMs([{ start: 20 * S, end: 30 * S }], 0, 10 * S)).toBe(0)
  })
})
