import { describe, expect, it } from '@jest/globals'
import {
  EMPTY_OUTCOME_FORM,
  getFalseAlertGroup,
  getOutcomeOptions,
  toCompleteInput,
  validateOutcome,
  type OutcomeForm,
} from '@/utils/visitOutcome.utils'

const PHOTO = { uri: 'file:///photo.jpg' }
const BASE = { cause: null, workNote: '  ', photos: [PHOTO] }

describe('getFalseAlertGroup', () => {
  it('chỉ loại cảnh báo có tham số chỉnh được mới có nhóm', () => {
    expect(getFalseAlertGroup('THRESHOLD_BREACH')).toBe('thresholds')
    expect(getFalseAlertGroup('NOISE_ANOMALY')).toBe('detection')
    expect(getFalseAlertGroup('LOW_RETURN_RATE')).toBe('return_rate_drop')
    expect(getFalseAlertGroup('FORECAST_BREACH')).toBeNull()
    expect(getFalseAlertGroup(null)).toBeNull()
  })
})

describe('getOutcomeOptions', () => {
  it('phiếu phòng ngừa và lắp đặt không chọn kết cục', () => {
    expect(getOutcomeOptions({ kind: 'PREVENTIVE', alert_type: null })).toEqual([])
    expect(getOutcomeOptions({ kind: 'INSTALLATION', alert_type: null })).toEqual([])
  })

  it('báo động giả chỉ khi cảnh báo có tham số chỉnh được', () => {
    expect(getOutcomeOptions({ kind: 'REPAIR', alert_type: 'THRESHOLD_BREACH' })).toEqual([
      'FIXED',
      'FALSE_ALERT',
      'DEVICE_DAMAGED',
      'NOT_RESOLVED',
    ])
    expect(getOutcomeOptions({ kind: 'REPAIR', alert_type: 'SENSOR_ANOMALY' })).toEqual([
      'FIXED',
      'DEVICE_DAMAGED',
      'NOT_RESOLVED',
    ])
  })
})

describe('validateOutcome', () => {
  const check = (outcome: Parameters<typeof validateOutcome>[0]['outcome'], form: OutcomeForm, photoCount = 1) =>
    validateOutcome({ outcome, form, group: 'thresholds', isCauseRequired: true, cause: null, photoCount })

  it('đã xử lý xong cần nguyên nhân với cảnh báo thiết bị', () => {
    expect(check('FIXED', EMPTY_OUTCOME_FORM)).not.toBeNull()
    expect(
      validateOutcome({
        outcome: 'FIXED',
        form: EMPTY_OUTCOME_FORM,
        group: null,
        isCauseRequired: false,
        cause: null,
        photoCount: 0,
      }),
    ).toBeNull()
  })

  it('báo động giả cần số đo, một đề xuất trong khoảng và ảnh', () => {
    const form = { ...EMPTY_OUTCOME_FORM, measuredValue: '33,5', proposed: { temp_max: '34' } }
    expect(check('FALSE_ALERT', form)).toBeNull()
    expect(check('FALSE_ALERT', { ...form, measuredValue: '' })).not.toBeNull()
    expect(check('FALSE_ALERT', { ...form, proposed: { temp_max: ' ' } })).not.toBeNull()
    expect(check('FALSE_ALERT', { ...form, proposed: { temp_max: '500' } })).not.toBeNull()
    expect(check('FALSE_ALERT', form, 0)).not.toBeNull()
  })

  it('thiết bị hỏng cần bộ phận, đã thay chưa và ảnh; đã thay thì cần nguyên nhân', () => {
    const form = { ...EMPTY_OUTCOME_FORM, part: 'Rơ le bơm', replacedOnSite: false }
    expect(check('DEVICE_DAMAGED', form)).toBeNull()
    expect(check('DEVICE_DAMAGED', { ...form, replacedOnSite: null })).not.toBeNull()
    expect(check('DEVICE_DAMAGED', { ...form, replacedOnSite: true })).not.toBeNull()
    expect(check('DEVICE_DAMAGED', form, 0)).not.toBeNull()
  })

  it('chưa xử lý được cần những gì đã thử', () => {
    expect(check('NOT_RESOLVED', EMPTY_OUTCOME_FORM, 0)).not.toBeNull()
    expect(check('NOT_RESOLVED', { ...EMPTY_OUTCOME_FORM, triedNote: 'Khởi động lại' }, 0)).toBeNull()
  })
})

describe('toCompleteInput', () => {
  it('mỗi kết cục chỉ gửi trường của nó', () => {
    expect(toCompleteInput('NOT_RESOLVED', { ...EMPTY_OUTCOME_FORM, triedNote: ' Đã thử ' }, BASE)).toEqual({
      outcome: 'NOT_RESOLVED',
      triedNote: 'Đã thử',
      photos: [],
    })
    expect(
      toCompleteInput(
        'FALSE_ALERT',
        { ...EMPTY_OUTCOME_FORM, measuredValue: '33,5', proposed: { temp_max: '34', temp_min: '' } },
        BASE,
      ),
    ).toEqual({ outcome: 'FALSE_ALERT', measuredValue: 33.5, proposed: { temp_max: 34 }, workNote: undefined, photos: [PHOTO] })
    expect(
      toCompleteInput(
        'DEVICE_DAMAGED',
        { ...EMPTY_OUTCOME_FORM, part: ' Rơ le ', replacedOnSite: false },
        { ...BASE, cause: 'PUMP' },
      ),
    ).toEqual({
      outcome: 'DEVICE_DAMAGED',
      part: 'Rơ le',
      replacedOnSite: false,
      cause: undefined,
      workNote: undefined,
      photos: [PHOTO],
    })
  })

  it('phiếu không chọn kết cục thì không gửi outcome', () => {
    expect(toCompleteInput(null, EMPTY_OUTCOME_FORM, BASE).outcome).toBeUndefined()
  })
})
