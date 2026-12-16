import { describe, expect, it } from '@jest/globals'
import { buildFloorLabelLines, buildQrLabelsHtml } from '@/utils/qrLabel.utils'
import { buildZoneCode, parseZoneCode } from '@/utils/qrCode.utils'

describe('buildZoneCode', () => {
  it('ra đúng định dạng mã tầng mà bộ đọc nhận lại được', () => {
    expect(buildZoneCode('6750a1b2c3d4e5f601234567')).toBe('swiftletcare://zone?z=6750a1b2c3d4e5f601234567')
    expect(parseZoneCode(buildZoneCode('6750a1b2c3d4e5f601234567'))).toBe('6750a1b2c3d4e5f601234567')
  })
})

describe('buildFloorLabelLines', () => {
  it('ghi tầng trước tên khu vực', () => {
    expect(buildFloorLabelLines({ name: 'Phòng ấp', floor: 2 }, 'Nhà A').map(line => line.text)).toEqual([
      'SwiftletCare',
      'Nhà A',
      'Tầng 2 · Phòng ấp',
      'Quét để chọn tầng khi thiết lập bộ điều khiển',
    ])
  })

  it('tên khu vực đã là "Tầng n" hoặc chưa có tầng thì chỉ ghi tên', () => {
    expect(buildFloorLabelLines({ name: 'Tầng 3', floor: 3 }, 'Nhà A')[2].text).toBe('Tầng 3')
    expect(buildFloorLabelLines({ name: 'Mái', floor: 0 }, 'Nhà A')[2].text).toBe('Mái')
  })
})

describe('buildQrLabelsHtml', () => {
  it('nhúng SVG của mã và thoát HTML chữ người dùng đặt', () => {
    const html = buildQrLabelsHtml('Nhà <A>', [{ svg: '<svg></svg>', lines: [{ text: 'A & B', isStrong: true }] }])
    expect(html).toContain('<title>Nhà &lt;A&gt;</title>')
    expect(html).toContain('<div class="label"><svg></svg><div class="text"><div class="strong">A &amp; B</div></div></div>')
    expect(html).toContain('width: 60mm; height: 32mm')
  })
})
