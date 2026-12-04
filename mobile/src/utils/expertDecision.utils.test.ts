import { describe, expect, it } from '@jest/globals'
import {
  getPersonName,
  getPlaceText,
  getProposalChangeRows,
  getReviewCardTitle,
  getReviewChangeRows,
  getReviewStatusTone,
  type PlaceDirectory,
} from '@/utils/expertDecision.utils'

const directory: PlaceDirectory = {
  zoneById: new Map([['zone-1', { name: 'Tầng 1', house_id: 'house-a' }]]),
  houseById: new Map([['house-a', { name: 'Nhà A' }]]),
}

describe('trạng thái và tên thẻ như trang Duyệt & đề xuất của web', () => {
  it('màu nhãn: chờ duyệt, đã giữ / đã áp dụng, đã hoàn tác / đã từ chối, còn lại trung tính', () => {
    expect(getReviewStatusTone('PENDING_REVIEW')).toBe('pending')
    expect(getReviewStatusTone('PROPOSED')).toBe('pending')
    expect(getReviewStatusTone('ACCEPTED')).toBe('positive')
    expect(getReviewStatusTone('APPROVED')).toBe('positive')
    expect(getReviewStatusTone('REVERTED')).toBe('negative')
    expect(getReviewStatusTone('REJECTED')).toBe('negative')
    expect(getReviewStatusTone('ADJUSTED')).toBe('neutral')
    expect(getReviewStatusTone('SUPERSEDED')).toBe('neutral')
  })

  it('tên thẻ theo nhóm tham số', () => {
    expect(getReviewCardTitle('thresholds')).toBe('Thay đổi ngưỡng môi trường')
    expect(getReviewCardTitle('counting_ring')).toBe('Vẽ lại vòng đếm')
  })
})

describe('getPlaceText', () => {
  it('ghi "Nhà · Zone", chỉ nhà, hoặc nhà kèm camera đếm chim', () => {
    expect(getPlaceText({ zoneId: 'zone-1' }, directory)).toBe('Nhà A · Tầng 1')
    expect(getPlaceText({ houseId: 'house-a' }, directory)).toBe('Nhà A')
    expect(getPlaceText({ houseId: 'house-a', isCamera: true }, directory)).toBe('Nhà A · Camera đếm chim')
  })

  it('nhà, Zone đã xoá (không tra được tên) thì null', () => {
    expect(getPlaceText({ zoneId: 'zone-x', houseId: 'house-x' }, directory)).toBeNull()
    expect(getPlaceText({}, directory)).toBeNull()
  })
})

describe('getPersonName', () => {
  it('có tên thì ghi tên, backend chỉ trả id hoặc tên rỗng thì ghi tên vai trò', () => {
    expect(getPersonName({ _id: 'u1', full_name: ' Lê Lan ' }, 'Chủ trại')).toBe('Lê Lan')
    expect(getPersonName('u1', 'Chủ trại')).toBe('Chủ trại')
    expect(getPersonName({ _id: 'u1', full_name: '' }, 'Chuyên gia')).toBe('Chuyên gia')
    expect(getPersonName(null, 'Chuyên gia')).toBe('Chuyên gia')
  })
})

describe('getReviewChangeRows', () => {
  it('mỗi chỉ số đổi một dòng cũ → mới kèm đơn vị, bỏ chỉ số không đổi', () => {
    const rows = getReviewChangeRows({
      old_values: { temp_max: 32, humidity_min: 75 },
      new_values: { temp_max: 33.5, humidity_min: 75 },
    })
    expect(rows).toEqual([{ kind: 'value', label: 'Nhiệt độ cao nhất', before: '32°C', after: '33,5°C' }])
  })

  it('khoá chỉ còn ở bản cũ vẫn tính; công tắc ghi Bật / Tắt; khoá chưa có tên ghi "Tham số khác"', () => {
    expect(getReviewChangeRows({ old_values: { noise_margin_db: 15 }, new_values: {} })).toEqual([
      { kind: 'value', label: 'Ồn vượt mức nền', before: '15 dB', after: '_' },
    ])
    expect(getReviewChangeRows({ old_values: { fuzzy_input_filter: true }, new_values: { fuzzy_input_filter: false } })).toEqual([
      { kind: 'value', label: 'Lọc nhiễu số đo', before: 'Bật', after: 'Tắt' },
    ])
    expect(getReviewChangeRows({ old_values: { brand_new_key: 1 }, new_values: { brand_new_key: 2 } })).toEqual([
      { kind: 'value', label: 'Tham số khác', before: '1', after: '2' },
    ])
  })

  it('đã quay về giá trị cũ thì không còn dòng nào', () => {
    expect(getReviewChangeRows({ old_values: { temp_max: 32 }, new_values: { temp_max: 32 } })).toEqual([])
  })

  it('lịch đếm: thêm, bỏ, sửa hồ sơ theo mùa và khung tạm, đổi khung mặc định của nhà', () => {
    const windows = { morning: { start: '05:00', end: '07:00' }, evening: { start: '17:00', end: '19:00' } }
    const rows = getReviewChangeRows({
      old_values: {
        profiles: [{ name: 'Mùa khô', from: '01-01', to: '03-31', ...windows }],
        temporary: [{ from: '2026-12-01', to: '2026-12-01', ...windows }],
        default_windows: null,
      },
      new_values: {
        profiles: [{ name: 'Mùa mưa', from: '06-01', to: '08-31', ...windows }],
        temporary: [{ from: '2026-12-01', to: '2026-12-03', ...windows }],
        default_windows: windows,
      },
    })
    expect(rows).toEqual([
      { kind: 'added', text: 'Thêm hồ sơ Mùa mưa (01/06–31/08): Sáng 05:00–07:00, chiều 17:00–19:00' },
      { kind: 'removed', text: 'Bỏ hồ sơ Mùa khô (01/01–31/03): Sáng 05:00–07:00, chiều 17:00–19:00' },
      { kind: 'changed', text: 'Sửa khung tạm 01/12/2026: Ngày 01/12/2026 → 01/12/2026–03/12/2026' },
      { kind: 'changed', text: 'Khung mặc định của nhà: Khung hệ thống → Sáng 05:00–07:00, chiều 17:00–19:00' },
    ])
  })

  it('vòng đếm: thêm vòng, sửa số điểm và hướng, bỏ vòng', () => {
    const triangle = { points: [[0, 0], [1, 0], [1, 1]], into_ring_is_exit: false }
    const square = { points: [[0, 0], [1, 0], [1, 1], [0, 1]], into_ring_is_exit: true }
    expect(getReviewChangeRows({ old_values: { rings: [triangle] }, new_values: { rings: [square, triangle] } })).toEqual([
      {
        kind: 'changed',
        text: 'Sửa vòng 1: 3 → 4 điểm; Chim bay vào vòng là chim về tổ → Chim bay vào vòng là chim ra khỏi tổ',
      },
      { kind: 'added', text: 'Thêm vòng 2: 3 điểm, Chim bay vào vòng là chim về tổ' },
    ])
    expect(getReviewChangeRows({ old_values: { rings: [triangle] }, new_values: { rings: [] } })).toEqual([
      { kind: 'removed', text: 'Bỏ vòng 1: 3 điểm' },
    ])
  })
})

describe('getProposalChangeRows', () => {
  it('đủ mọi hệ số được đề xuất, hệ số đang dùng → đề xuất', () => {
    const rows = getProposalChangeRows({
      current_values: { fuzzy_humidity_band: 5, fuzzy_input_filter: true },
      suggested_values: { fuzzy_humidity_band: 6.5, fuzzy_input_filter: true },
    })
    expect(rows).toEqual([
      { kind: 'value', label: 'Dải biên độ ẩm', before: '5%RH', after: '6,5%RH' },
      { kind: 'value', label: 'Lọc nhiễu số đo', before: 'Bật', after: 'Bật' },
    ])
  })
})
