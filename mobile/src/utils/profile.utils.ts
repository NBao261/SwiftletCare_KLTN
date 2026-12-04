import type {
  ConfigProfile,
  ConfigProfileInput,
  ConfigProfileStatus,
  DetectionTuning,
  FuzzyTuning,
  HouseStage,
  SpeakerWindow,
  Thresholds,
  Zone,
} from '@/types'
import { t } from '@/utils/i18n.utils'
import {
  DETECTION_TUNING_RULES,
  FUZZY_TUNING_RULES,
  THRESHOLD_RULES,
  NAME_MAX_LENGTH,
  parseNumberDraft,
  toInputText,
  validateNumberDraft,
  validateThresholdDraft,
  type DraftErrors,
  type FuzzyNumberKey,
  type NumberDraft,
} from '@/utils/settingsValidation.utils'

// Nhóm của hồ sơ cấu hình (api-spec ConfigProfileInput), theo thứ tự hiện trên form
export type ProfileGroupKey = 'thresholds' | 'fuzzy_tuning' | 'detection_tuning' | 'speaker_schedule'
export const PROFILE_GROUPS: readonly ProfileGroupKey[] = ['thresholds', 'fuzzy_tuning', 'detection_tuning', 'speaker_schedule']

// Tên nhóm theo chữ của các mục Cài đặt nhà trên mobile
const PROFILE_GROUP_LABELS: Record<ProfileGroupKey, string> = {
  thresholds: 'Ngưỡng môi trường',
  fuzzy_tuning: 'Tự điều khiển phun sương và quạt',
  detection_tuning: 'Tham số phát hiện',
  speaker_schedule: 'Lịch phát loa',
}

const STATUS_LABELS: Record<ConfigProfileStatus, string> = {
  DRAFT: 'Bản nháp',
  APPROVED: 'Đã duyệt',
  ARCHIVED: 'Đã lưu trữ',
}

export const THRESHOLD_KEYS = Object.keys(THRESHOLD_RULES) as (keyof Thresholds)[]
export const FUZZY_KEYS = Object.keys(FUZZY_TUNING_RULES) as FuzzyNumberKey[]
export const DETECTION_KEYS = Object.keys(DETECTION_TUNING_RULES) as (keyof DetectionTuning)[]
// Lịch loa có 1–2 khung giờ tròn (api-spec speaker_schedule.windows)
export const MAX_SPEAKER_WINDOWS = 2
const WHOLE_HOUR = /^([01]\d|2[0-4]):00$/

export function getProfileGroupLabel(group: ProfileGroupKey): string {
  return t(PROFILE_GROUP_LABELS[group])
}

export function getConfigProfileStatusLabel(status: ConfigProfileStatus): string {
  return t(STATUS_LABELS[status])
}

// Các nhóm có trong một hồ sơ
export function getProfileGroups(profile: Pick<ConfigProfileInput, ProfileGroupKey>): ProfileGroupKey[] {
  return PROFILE_GROUPS.filter(group => profile[group] !== undefined && profile[group] !== null)
}

// Bản nháp của form soạn hồ sơ: ô số giữ chuỗi để còn biết ô bỏ trống
export interface ProfileDraft {
  name: string
  stage: HouseStage | null
  groups: Record<ProfileGroupKey, boolean>
  thresholds: NumberDraft<keyof Thresholds>
  fuzzy: NumberDraft<FuzzyNumberKey>
  inputFilter: boolean
  detection: NumberDraft<keyof DetectionTuning>
  speakerEnabled: boolean
  speakerWindows: SpeakerWindow[]
}

function textDraft<K extends string>(keys: readonly K[], values: Partial<Record<K, number>> | undefined): NumberDraft<K> {
  const draft = {} as NumberDraft<K>
  for (const key of keys) draft[key] = toInputText(values?.[key])
  return draft
}

// Hồ sơ mới: chưa bật nhóm nào; hoặc bản nháp của một hồ sơ đang có để sửa
export function createProfileDraft(profile?: ConfigProfile): ProfileDraft {
  return {
    name: profile?.name ?? '',
    stage: profile?.stage ?? null,
    groups: {
      thresholds: Boolean(profile?.thresholds),
      fuzzy_tuning: Boolean(profile?.fuzzy_tuning),
      detection_tuning: Boolean(profile?.detection_tuning),
      speaker_schedule: Boolean(profile?.speaker_schedule),
    },
    thresholds: textDraft(THRESHOLD_KEYS, profile?.thresholds),
    fuzzy: textDraft(FUZZY_KEYS, profile?.fuzzy_tuning),
    inputFilter: profile?.fuzzy_tuning?.fuzzy_input_filter ?? true,
    detection: textDraft(DETECTION_KEYS, profile?.detection_tuning),
    speakerEnabled: profile?.speaker_schedule?.enabled ?? true,
    speakerWindows: profile?.speaker_schedule?.windows ?? [{ start: '17:00', end: '19:00' }],
  }
}

// Bớt bước soạn: lấy giá trị đang chạy của một Zone cho ngưỡng, hệ số, tham số phát hiện và bật ba nhóm đó; người dùng chỉ sửa
// phần khác. Lịch loa nằm ở bộ điều khiển, không có ở Zone, nên giữ nguyên
export function fillDraftFromZone(draft: ProfileDraft, zone: Pick<Zone, 'thresholds' | 'fuzzy_tuning' | 'detection_tuning'>): ProfileDraft {
  return {
    ...draft,
    groups: {
      ...draft.groups,
      thresholds: true,
      fuzzy_tuning: Boolean(zone.fuzzy_tuning) || draft.groups.fuzzy_tuning,
      detection_tuning: Boolean(zone.detection_tuning) || draft.groups.detection_tuning,
    },
    thresholds: textDraft(THRESHOLD_KEYS, zone.thresholds),
    fuzzy: zone.fuzzy_tuning ? textDraft(FUZZY_KEYS, zone.fuzzy_tuning) : draft.fuzzy,
    inputFilter: zone.fuzzy_tuning?.fuzzy_input_filter ?? draft.inputFilter,
    detection: zone.detection_tuning ? textDraft(DETECTION_KEYS, zone.detection_tuning) : draft.detection,
  }
}

export interface ProfileDraftErrors {
  name?: string
  // Chưa bật nhóm nào
  groups?: string
  thresholds: DraftErrors<keyof Thresholds>
  fuzzy: DraftErrors<FuzzyNumberKey>
  detection: DraftErrors<keyof DetectionTuning>
  speaker?: string
}

// Lỗi của khung loa: giờ tròn HH:00, kết thúc tối đa 24:00 và sau giờ bắt đầu
function validateSpeakerWindows(windows: readonly SpeakerWindow[]): string | undefined {
  if (windows.length === 0 || windows.length > MAX_SPEAKER_WINDOWS) return t('Cần 1 hoặc 2 khung phát loa')
  for (const window of windows) {
    if (!WHOLE_HOUR.test(window.start) || !WHOLE_HOUR.test(window.end) || window.start === '24:00') {
      return t('Giờ phát loa là giờ tròn, ví dụ 17:00')
    }
    if (window.end <= window.start) return t('Giờ kết thúc phải sau giờ bắt đầu')
  }
  return undefined
}

// Cùng luật với backend: tên bắt buộc, ít nhất một nhóm, nhóm đã bật thì đủ mọi khoá và trong khoảng như khi sửa một Zone
export function validateProfileDraft(draft: ProfileDraft): ProfileDraftErrors {
  const name = draft.name.trim()
  return {
    name: name === '' ? t('Không được để trống') : name.length > NAME_MAX_LENGTH ? t('Tối đa {max} ký tự', { max: NAME_MAX_LENGTH }) : undefined,
    groups: PROFILE_GROUPS.some(group => draft.groups[group]) ? undefined : t('Chọn ít nhất một nhóm cấu hình'),
    thresholds: draft.groups.thresholds ? validateThresholdDraft(draft.thresholds) : {},
    fuzzy: draft.groups.fuzzy_tuning ? validateNumberDraft(draft.fuzzy, FUZZY_TUNING_RULES) : {},
    detection: draft.groups.detection_tuning ? validateNumberDraft(draft.detection, DETECTION_TUNING_RULES) : {},
    speaker: draft.groups.speaker_schedule ? validateSpeakerWindows(draft.speakerWindows) : undefined,
  }
}

export function hasProfileDraftErrors(errors: ProfileDraftErrors): boolean {
  return Boolean(
    errors.name ||
      errors.groups ||
      errors.speaker ||
      Object.keys(errors.thresholds).length > 0 ||
      Object.keys(errors.fuzzy).length > 0 ||
      Object.keys(errors.detection).length > 0,
  )
}

// Bản nháp đã kiểm thành thân request: chỉ gửi nhóm đã bật (nhóm không gửi thì bỏ khỏi hồ sơ)
export function profileInputOf(draft: ProfileDraft): ConfigProfileInput {
  const input: ConfigProfileInput = { name: draft.name.trim(), stage: draft.stage }
  if (draft.groups.thresholds) input.thresholds = parseNumberDraft(draft.thresholds, THRESHOLD_KEYS)
  if (draft.groups.fuzzy_tuning) {
    const fuzzy: FuzzyTuning = { ...parseNumberDraft(draft.fuzzy, FUZZY_KEYS), fuzzy_input_filter: draft.inputFilter }
    input.fuzzy_tuning = fuzzy
  }
  if (draft.groups.detection_tuning) input.detection_tuning = parseNumberDraft(draft.detection, DETECTION_KEYS)
  if (draft.groups.speaker_schedule) input.speaker_schedule = { enabled: draft.speakerEnabled, windows: draft.speakerWindows }
  return input
}
