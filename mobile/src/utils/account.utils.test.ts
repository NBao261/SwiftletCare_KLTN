import { describe, expect, it } from '@jest/globals'
import { formatDayWindowsInline } from '@/utils/countingSchedule.utils'
import type { FarmMember } from '@/types'
import {
  buildDecisionDetail,
  describeActivityChanges,
  describeReviewChanges,
  formatRingCount,
  getActivityVerdict,
  getDaysLeft,
  getDeletionDeadline,
  getDecisionActorText,
  getDecisionLines,
  getDetailPreview,
  getExpertActionLabel,
  getMemberRoleLabel,
  getProposalImpactLines,
  getProposalLines,
  humanizeChangeText,
  isReviewPending,
  ringRecordsOf,
  sortMembers,
  summarizeMembers,
} from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getAlertTypeLabelOrOther } from '@/utils/label.utils'

function buildMember(userId: string, extra: Partial<FarmMember> = {}): FarmMember {
  return { user_id: userId, is_primary: false, joined_at: '2026-10-01T00:00:00.000Z', ...extra }
}

describe('thành viên farm', () => {
  it('gọi đúng vai trò: chủ chính, đồng sở hữu (kể cả member cũ không có role), chuyên gia', () => {
    expect(getMemberRoleLabel(buildMember('owner', { is_primary: true }), 'owner')).toBe('Chủ chính')
    expect(getMemberRoleLabel(buildMember('owner'), 'owner')).toBe('Chủ chính')
    expect(getMemberRoleLabel(buildMember('co-owner'), 'owner')).toBe('Đồng sở hữu')
    expect(getMemberRoleLabel(buildMember('expert', { role: 'DOMAIN_EXPERT' }), 'owner')).toBe('Chuyên gia')
    expect(getMemberRoleLabel(buildMember('tech', { role: 'FARM_TECHNICIAN' }), 'owner')).toBe('Kỹ thuật viên nhà yến')
  })

  it('xếp chủ chính, rồi đồng sở hữu, chuyên gia, kỹ thuật viên; cùng nhóm thì vào trước đứng trước', () => {
    const members = [
      buildMember('tech', { role: 'FARM_TECHNICIAN' }),
      buildMember('expert', { role: 'DOMAIN_EXPERT' }),
      buildMember('co-owner-late', { joined_at: '2026-10-05T00:00:00.000Z' }),
      buildMember('owner', { is_primary: true }),
      buildMember('co-owner-early', { joined_at: '2026-10-02T00:00:00.000Z' }),
    ]
    expect(sortMembers(members, 'owner').map(member => member.user_id)).toEqual([
      'owner',
      'co-owner-early',
      'co-owner-late',
      'expert',
      'tech',
    ])
  })
})

describe('các hàm phụ của trang Tài khoản', () => {
  it('đếm ngày còn lại, quá hạn thì 0', () => {
    const now = Date.parse('2026-11-02T00:00:00.000Z')
    expect(getDaysLeft('2026-11-09T00:00:00.000Z', now)).toBe(7)
    expect(getDaysLeft('2026-11-02T12:00:00.000Z', now)).toBe(1)
    expect(getDaysLeft('2026-11-01T00:00:00.000Z', now)).toBe(0)
  })

  it('hạn xử lý yêu cầu xoá là 30 ngày sau khi gửi', () => {
    expect(getDeletionDeadline('2026-11-02T00:00:00.000Z')).toBe('2026-12-02T00:00:00.000Z')
  })

  it('mục chờ duyệt và đề xuất đã gửi là còn chờ', () => {
    expect(isReviewPending('PENDING_REVIEW')).toBe(true)
    expect(isReviewPending('PROPOSED')).toBe(true)
    expect(isReviewPending('ACCEPTED')).toBe(false)
  })

  it('tên quyết định theo mã action của backend như ô lọc của web, mã lạ thì "Quyết định khác"', () => {
    expect(getExpertActionLabel('ALERT_VERDICT_SET')).toBe('Kiểm chứng cảnh báo')
    expect(getExpertActionLabel('REVIEW_REVERTED')).toBe('Hoàn tác thay đổi của chủ nhà yến')
    expect(getExpertActionLabel('SOMETHING_NEW')).toBe('Quyết định khác')
  })

  it('đọc kết quả phán quyết trong metadata, giá trị lạ thì null', () => {
    expect(getActivityVerdict({ result: 'REJECTED' })).toBe('REJECTED')
    expect(getActivityVerdict({ result: 'MAYBE' })).toBeNull()
    expect(getActivityVerdict(undefined)).toBeNull()
  })
})

describe('describeActivityChanges', () => {
  it('ghi rõ ngưỡng nào đổi, từ bao nhiêu thành bao nhiêu, bỏ giá trị không đổi', () => {
    const lines = describeActivityChanges({
      action: 'THRESHOLD_UPDATED',
      metadata: {
        source: 'MANUAL',
        before: { temp_min: 26, temp_max: 32, humidity_min: 75 },
        after: { temp_min: 26, temp_max: 33.5, humidity_min: 80 },
      },
    })
    expect(lines).toEqual(['Nhiệt độ cao nhất: 32°C → 33,5°C', 'Độ ẩm thấp nhất: 75% → 80%'])
  })

  it('đặt lại mặc định và áp gợi ý ghi thêm dòng nguồn; công tắc lọc nhiễu ghi Bật / Tắt', () => {
    expect(
      describeActivityChanges({ action: 'THRESHOLD_UPDATED', metadata: { source: 'RESET_TO_DEFAULT', before: { nh3_max: 25 }, after: { nh3_max: 20 } } }),
    ).toEqual(['Đặt lại về mặc định hệ thống', 'NH3 tối đa: 25 ppm → 20 ppm'])
    expect(
      describeActivityChanges({
        action: 'FUZZY_TUNING_UPDATED',
        metadata: { source: 'SUGGESTION_APPROVED', before: { fuzzy_input_filter: true }, after: { fuzzy_input_filter: false } },
      }),
    ).toEqual(['Áp gợi ý hệ số của hệ thống', 'Lọc nhiễu số đo: Bật → Tắt'])
  })

  it('tham số phát hiện, mức giảm tỷ lệ về tổ dùng đúng tên trên màn cài đặt; khoá lạ không hiện mã thô', () => {
    expect(
      describeActivityChanges({
        action: 'DETECTION_TUNING_UPDATED',
        metadata: { before: { noise_margin_db: 15, unknown_key: 1 }, after: { noise_margin_db: 18, unknown_key: 2 } },
      }),
    ).toEqual(['Ồn vượt mức nền: 15 dB → 18 dB'])
    expect(
      describeActivityChanges({ action: 'BIRD_COUNT_TUNING_UPDATED', metadata: { before: { return_rate_drop_pct: 20 }, after: { return_rate_drop_pct: 25 } } }),
    ).toEqual(['Tỷ lệ về tổ giảm: 20% → 25%'])
  })

  it('vòng đếm ghi số đỉnh và phía; từ chối gợi ý ghi lý do, phán quyết ghi ghi chú', () => {
    expect(
      describeActivityChanges({ action: 'COUNTING_RING_UPDATED', metadata: { before: null, after: { points: [1, 2, 3, 4], into_ring_is_exit: false } } }),
    ).toEqual(['Vòng đếm 4 đỉnh, trong vòng là phía trong nhà'])
    expect(describeActivityChanges({ action: 'PROPOSAL_REJECTED', metadata: { note: ' Chưa đủ dữ liệu ' } })).toEqual([
      'Lý do: Chưa đủ dữ liệu',
    ])
    expect(describeActivityChanges({ action: 'ALERT_VERDICT_SET', metadata: { result: 'REJECTED', note: 'Báo nhầm' } })).toEqual([
      'Ghi chú: Báo nhầm',
    ])
  })
})

describe('humanizeChangeText', () => {
  it('đổi mã trường trong nội dung thông báo sang tên chỉ số kèm đơn vị, giữ phần chữ khác và khoá lạ', () => {
    expect(humanizeChangeText('Khu vực "Tầng 2" — 11/11/2026 14:30. humidity_min 75 → 80, fuzzy_input_filter true → false')).toBe(
      'Khu vực "Tầng 2" — 11/11/2026 14:30. Độ ẩm thấp nhất: 75% → 80%, Lọc nhiễu số đo: Bật → Tắt',
    )
    expect(humanizeChangeText('temp_max null → 33.5')).toBe('Nhiệt độ cao nhất: 33,5°C')
    expect(humanizeChangeText('la_ma 1 → 2')).toBe('la_ma 1 → 2')
  })
})

describe('summarizeMembers', () => {
  it('đếm theo nhóm, theo thứ tự chủ chính → đồng sở hữu → chuyên gia → kỹ thuật viên, bỏ nhóm không có ai', () => {
    const members: FarmMember[] = [
      { user_id: 'tech-1', is_primary: false, role: 'FARM_TECHNICIAN', joined_at: '2026-11-02T00:00:00.000Z' },
      { user_id: 'owner', is_primary: true, role: 'FARM_OWNER', joined_at: '2026-11-01T00:00:00.000Z' },
      { user_id: 'tech-2', is_primary: false, role: 'FARM_TECHNICIAN', joined_at: '2026-11-03T00:00:00.000Z' },
      { user_id: 'expert', is_primary: false, role: 'DOMAIN_EXPERT', joined_at: '2026-11-04T00:00:00.000Z' },
    ]
    expect(summarizeMembers(members, 'owner')).toBe('1 chủ chính · 1 chuyên gia · 2 kỹ thuật viên nhà yến')
  })
})

describe('describeReviewChanges', () => {
  it('mức chỉ số sức khỏe: tên, giá trị cũ → mới kèm đơn vị, bỏ giá trị không đổi', () => {
    const lines = describeReviewChanges({
      group: 'health_levels',
      old_values: { air_slight_h: 2, in_range_slight_pct: 80 },
      new_values: { air_slight_h: 3, in_range_slight_pct: 80 },
    })
    expect(lines).toEqual(['Không khí vượt ngưỡng: nhẹ từ: 2 giờ → 3 giờ'])
  })

  it('vòng đếm: số đỉnh và phía trong vòng của vòng mới', () => {
    const lines = describeReviewChanges({
      group: 'counting_ring',
      old_values: { ring: null },
      new_values: { ring: { points: [[0, 0], [1, 0], [1, 1]], into_ring_is_exit: false } },
    })
    expect(lines).toEqual(['Vòng đếm 3 đỉnh, trong vòng là phía trong nhà'])
  })

  it('lịch đếm: số hồ sơ theo mùa và khung tạm trước / sau', () => {
    const lines = describeReviewChanges({
      group: 'counting_schedule',
      old_values: { profiles: [], temporary: [] },
      new_values: { profiles: [{ name: 'Mùa mưa' }], temporary: [] },
    })
    expect(lines).toEqual(['Hồ sơ theo mùa: 0 → 1', 'Khung tạm: 0 → 0'])
  })

  it('lịch đếm: đổi khung mặc định của nhà thì thêm một dòng cũ → mới', () => {
    const own = { morning: { start: '05:00', end: '06:30' }, evening: { start: '17:00', end: '18:30' } }
    const lines = describeReviewChanges({
      group: 'counting_schedule',
      old_values: { profiles: [], temporary: [] },
      new_values: { profiles: [], temporary: [], default_windows: own },
    })
    expect(lines).toEqual([
      'Hồ sơ theo mùa: 0 → 0',
      'Khung tạm: 0 → 0',
      `Khung mặc định: Khung hệ thống → ${formatDayWindowsInline(own)}`,
    ])
  })
})

describe('vòng đếm nhiều vòng (camera có tới 4 vòng)', () => {
  const ring = (count: number, isExit = false) => ({
    points: Array.from({ length: count }, (_, index) => [index, index]),
    into_ring_is_exit: isExit,
  })

  it('mục chờ duyệt kiểu mới: mỗi vòng một dòng, đánh số khi có nhiều vòng', () => {
    const lines = describeReviewChanges({
      group: 'counting_ring',
      old_values: { rings: [] },
      new_values: { rings: [ring(4), ring(5, true)] },
    })
    expect(lines).toEqual([
      'Vòng 1: Vòng đếm 4 đỉnh, trong vòng là phía trong nhà',
      'Vòng 2: Vòng đếm 5 đỉnh, trong vòng là phía ngoài trời',
    ])
  })

  it('hai vòng giống nhau vẫn ra hai dòng khác nhau (không trùng key khi hiển thị)', () => {
    const lines = describeReviewChanges({
      group: 'counting_ring',
      old_values: { rings: [] },
      new_values: { rings: [ring(4), ring(4)] },
    })
    expect(new Set(lines).size).toBe(2)
  })

  it('xoá hết vòng thì ghi camera dùng lại vòng mặc định', () => {
    const lines = describeReviewChanges({ group: 'counting_ring', old_values: { rings: [ring(4)] }, new_values: { rings: [] } })
    expect(lines).toEqual(['Xoá vòng đếm, camera dùng lại vòng mặc định'])
  })

  it('log quyết định kiểu mới: after là danh sách vòng', () => {
    const lines = describeActivityChanges({
      action: 'COUNTING_RING_UPDATED',
      metadata: { before: [ring(4)], after: [ring(6)] },
    })
    expect(lines).toEqual(['Vòng đếm 6 đỉnh, trong vòng là phía trong nhà'])
  })

  it('mục thiếu dữ liệu vòng thì không ghi gì', () => {
    expect(describeReviewChanges({ group: 'counting_ring', old_values: {}, new_values: {} })).toEqual([])
  })
})

describe('getDetailPreview', () => {
  it('ít dòng thì giữ nguyên', () => {
    expect(getDetailPreview(['a', 'b'])).toEqual(['a', 'b'])
    expect(getDetailPreview([])).toEqual([])
  })

  it('nhiều dòng thì giữ 2 dòng đầu và ghi số dòng còn lại', () => {
    expect(getDetailPreview(['a', 'b', 'c', 'd'])).toEqual(['a', 'b', '+2 dòng khác'])
  })
})

describe('lịch sử quyết định như trang của web', () => {
  const longNote = 'Chim về muộn vì mưa kéo dài cả buổi chiều, '.repeat(5).trim()
  const ring = { points: [[0, 0], [1, 0], [1, 1]], into_ring_is_exit: false }

  it('kiểm chứng cảnh báo: kết luận và loại cảnh báo, rồi ghi chú giữ đủ trong ngoặc kép', () => {
    expect(getDecisionLines({ action: 'ALERT_VERDICT_SET', metadata: { result: 'REJECTED', note: longNote } })).toEqual([
      'Bác bỏ báo động giả',
      `"${longNote}"`,
    ])
    expect(getDecisionLines({ action: 'ALERT_VERDICT_SET', metadata: { result: 'CONFIRMED', type: 'NOISE_ANOMALY' } })).toEqual([
      `Xác nhận sự cố thật · ${getAlertTypeLabelOrOther('NOISE_ANOMALY')}`,
    ])
    // Thiếu cả kết luận và loại: ghi tên hành động, không để trống
    expect(getDecisionLines({ action: 'ALERT_VERDICT_SET', metadata: {} })).toEqual(['Kiểm chứng cảnh báo'])
  })

  it('kết luận báo cáo ghi câu kết luận; backend không lưu chữ thì một câu chung', () => {
    expect(getDecisionLines({ action: 'HEALTH_REPORT_CONCLUDED', metadata: { text: ' Đàn ổn định ' } })).toEqual([
      'Kết luận: "Đàn ổn định"',
    ])
    expect(getDecisionLines({ action: 'HEALTH_REPORT_CONCLUDED', metadata: { house_id: 'h1', kind: 'DAILY' } })).toEqual([
      'Đã cập nhật kết luận chuyên gia',
    ])
  })

  it('lịch đếm ghi từng khung tạm, hồ sơ theo mùa của lịch mới; không có gì là khung mặc định', () => {
    const after = {
      temporary: [
        { from: '2026-12-01', to: '2026-12-05' },
        { from: '2026-12-24', to: '2026-12-24' },
      ],
      profiles: [{ name: 'Mùa mưa', from: '06-01', to: '08-31' }],
    }
    expect(getDecisionLines({ action: 'COUNTING_SCHEDULE_UPDATED', metadata: { before: null, after } })).toEqual([
      'Khung tạm 01/12–05/12',
      'Khung tạm 24/12',
      'Hồ sơ Mùa mưa 01/06–31/08',
    ])
    expect(getDecisionLines({ action: 'COUNTING_SCHEDULE_UPDATED', metadata: { after: {} } })).toEqual(['Khung mặc định'])
  })

  it('vòng đếm ghi số vòng trước → sau rồi từng vòng; số vòng không đổi thì chỉ ghi số mới', () => {
    const lines = getDecisionLines({ action: 'COUNTING_RING_UPDATED', metadata: { before: [ring], after: [ring, ring] } })
    expect(lines[0]).toBe('Vòng đếm: 1 vòng → 2 vòng')
    expect(lines).toHaveLength(3)
    expect(getDecisionLines({ action: 'COUNTING_RING_UPDATED', metadata: { before: [ring], after: [ring] } })[0]).toBe(
      'Vòng đếm: 1 vòng',
    )
  })

  it('loại khác ghi từng chỉ số cũ → mới; không đọc được gì thì một câu chung', () => {
    expect(getDecisionLines({ action: 'THRESHOLD_UPDATED', metadata: {} })).toEqual([
      'Đã cập nhật thông số vận hành của trang trại',
    ])
  })

  it('người quyết định: tên rồi vai trò; chủ trại quyết thay khi farm chưa có chuyên gia ghi "thay chuyên gia"', () => {
    expect(getDecisionActorText({ actor: { _id: 'expert', full_name: 'Trần An' }, actor_role: 'DOMAIN_EXPERT' })).toBe(
      'Trần An · Chuyên gia',
    )
    expect(getDecisionActorText({ actor: { _id: 'owner', full_name: 'Lê Lan' }, actor_role: 'FARM_OWNER' })).toBe(
      'Lê Lan · Chủ trại · thay chuyên gia',
    )
    expect(getDecisionActorText({ actor: null, actor_role: 'FARM_OWNER' })).toBe('Chủ trại · thay chuyên gia')
  })

  it('bảng chi tiết: tên hành động, người làm, giờ, nơi và đủ mọi dòng nội dung', () => {
    const entry = {
      action: 'ALERT_VERDICT_SET',
      actor: { _id: 'expert', full_name: 'Trần An' },
      actor_role: 'DOMAIN_EXPERT' as const,
      metadata: { result: 'REJECTED', note: longNote },
      created_at: '2026-11-20T03:00:00.000Z',
    }
    const detail = buildDecisionDetail(entry, 'Nhà A · Tầng 1')
    expect(detail.title).toBe('Kiểm chứng cảnh báo')
    expect(detail.facts).toEqual([
      { label: 'Người làm', value: 'Trần An · Chuyên gia' },
      { label: 'Lúc', value: formatDateTime('2026-11-20T03:00:00.000Z') },
      { label: 'Nơi', value: 'Nhà A · Tầng 1' },
    ])
    expect(detail.lines).toEqual(getDecisionLines(entry))
    expect(buildDecisionDetail(entry, '').facts.at(-1)).toEqual({ label: 'Nơi', value: '_' })
  })

  it('gợi ý hệ số: lý do từ chối ở cuối', () => {
    const proposal = {
      current_values: { fuzzy_humidity_band: 5 },
      suggested_values: { fuzzy_humidity_band: 6 },
      note: longNote,
    }
    expect(getProposalLines(proposal).at(-1)).toBe(`Lý do: ${longNote}`)
  })
})

describe('số vòng đếm như web', () => {
  const ring = { points: [[0, 0], [1, 0], [1, 1]] }

  it('đọc danh sách vòng, vòng bọc trong { rings } / { ring } và một vòng của mục cũ; bỏ phần tử không có điểm', () => {
    expect(ringRecordsOf([ring, ring])).toHaveLength(2)
    expect(ringRecordsOf({ rings: [ring] })).toHaveLength(1)
    expect(ringRecordsOf({ ring })).toHaveLength(1)
    expect(ringRecordsOf(ring)).toHaveLength(1)
    expect(ringRecordsOf([{ name: 'không có điểm' }, null])).toEqual([])
  })

  it('không có vòng nào là vòng mặc định của camera', () => {
    expect(formatRingCount([ring, ring])).toBe('2 vòng')
    expect(formatRingCount([])).toBe('Vòng mặc định')
    expect(formatRingCount(null)).toBe('Vòng mặc định')
  })
})

describe('getProposalImpactLines', () => {
  it('thời gian trong ngưỡng và tần suất phun sương hiện tại → khi áp gợi ý', () => {
    expect(
      getProposalImpactLines({ predicted: { inRangeNow: 62, inRangeSuggested: 71, mistingNow: 30, mistingSuggested: 25 } }),
    ).toEqual(['Thời gian trong ngưỡng dự kiến 62% → 71%', 'Tần suất phun sương dự kiến 30% → 25%'])
  })

  it('bản ghi cũ chỉ có % trong ngưỡng dự kiến; không có dự báo thì không có dòng', () => {
    expect(getProposalImpactLines({ predicted_in_range_pct: 70 })).toEqual(['Thời gian trong ngưỡng dự kiến 70%'])
    expect(getProposalImpactLines({})).toEqual([])
  })
})
