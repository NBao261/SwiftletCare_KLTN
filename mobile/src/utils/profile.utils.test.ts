import { describe, expect, it } from '@jest/globals'
import type { Zone } from '@/types'
import {
  createProfileDraft,
  fillDraftFromZone,
  getProfileGroups,
  hasProfileDraftErrors,
  profileInputOf,
  validateProfileDraft,
} from '@/utils/profile.utils'

const zone: Pick<Zone, 'thresholds' | 'fuzzy_tuning' | 'detection_tuning'> = {
  thresholds: { temp_min: 26, temp_max: 30, humidity_min: 75, humidity_max: 90, light_max: 1, nh3_max: 20, co2_max: 2000 },
  fuzzy_tuning: { fuzzy_humidity_band: 5, fuzzy_temp_band: 2, fuzzy_fan_dry_level: 40, fuzzy_window_sec: 120, fuzzy_input_filter: false },
  detection_tuning: { noise_margin_db: 15, noise_min_sec: 10, pump_dry_on_sec: 300, pump_dry_min_rise_pct: 2, speaker_drop_pct: 70 },
}

describe('profile.utils', () => {
  it('hồ sơ mới chưa bật nhóm nào: báo cần tên và ít nhất một nhóm', () => {
    const errors = validateProfileDraft(createProfileDraft())
    expect(errors.name).toBeDefined()
    expect(errors.groups).toBeDefined()
    expect(hasProfileDraftErrors(errors)).toBe(true)
  })

  it('lấy giá trị từ khu vực: bật ba nhóm, đủ số, hợp lệ và gửi đúng nhóm đã bật', () => {
    const draft = { ...fillDraftFromZone(createProfileDraft(), zone), name: ' Mùa khô ' }
    expect(hasProfileDraftErrors(validateProfileDraft(draft))).toBe(false)
    const input = profileInputOf(draft)
    expect(input.name).toBe('Mùa khô')
    expect(input.thresholds?.temp_max).toBe(30)
    expect(input.fuzzy_tuning?.fuzzy_input_filter).toBe(false)
    expect(input.speaker_schedule).toBeUndefined()
    expect(getProfileGroups(input)).toEqual(['thresholds', 'fuzzy_tuning', 'detection_tuning'])
  })

  it('lịch loa: giờ tròn, kết thúc sau bắt đầu', () => {
    const draft = createProfileDraft()
    const withSpeaker = { ...draft, name: 'Loa', groups: { ...draft.groups, speaker_schedule: true } }
    expect(validateProfileDraft({ ...withSpeaker, speakerWindows: [{ start: '17:30', end: '19:00' }] }).speaker).toBeDefined()
    expect(validateProfileDraft({ ...withSpeaker, speakerWindows: [{ start: '19:00', end: '17:00' }] }).speaker).toBeDefined()
    expect(validateProfileDraft({ ...withSpeaker, speakerWindows: [{ start: '05:00', end: '24:00' }] }).speaker).toBeUndefined()
  })
})
