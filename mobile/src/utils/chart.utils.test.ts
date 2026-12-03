import { describe, expect, it } from '@jest/globals'
import { getEdgeValues, getTimeAxisTickIndices, getYAxisLabelWidth, hasChartData } from '@/utils/chart.utils'

describe('chart.utils', () => {
  it('trục Y rộng theo số chữ số, kẹp 32–64', () => {
    expect(getYAxisLabelWidth(30)).toBe(32)
    expect(getYAxisLabelWidth(2000)).toBe(40)
    expect(getYAxisLabelWidth(12.5, 1)).toBe(40)
    expect(getYAxisLabelWidth(123456789)).toBe(64)
  })

  it('biểu đồ chỉ có dữ liệu khi có ít nhất một số thật', () => {
    expect(hasChartData([null, undefined])).toBe(false)
    expect(hasChartData([null, 0])).toBe(true)
    expect(hasChartData([0, 0], false)).toBe(false)
  })
})

describe('getTimeAxisTickIndices', () => {
  it('chia đều, luôn có điểm đầu và cuối', () => {
    expect(getTimeAxisTickIndices(168, 4)).toEqual([0, 56, 111, 167])
    expect(getTimeAxisTickIndices(3, 4)).toEqual([0, 1, 2])
    expect(getTimeAxisTickIndices(1, 4)).toEqual([0])
    expect(getTimeAxisTickIndices(0, 4)).toEqual([])
  })
})

describe('getEdgeValues', () => {
  it('bỏ số thiếu ở hai đầu', () => {
    expect(getEdgeValues([null, 80, 82, null, 78.8, null])).toEqual({ first: 80, last: 78.8, lastIndex: 4 })
    expect(getEdgeValues([null, null])).toBeNull()
  })
})
