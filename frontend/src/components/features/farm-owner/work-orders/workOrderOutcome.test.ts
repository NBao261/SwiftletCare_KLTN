import { describe, expect, it } from 'vitest';
import {
  EMPTY_OUTCOME_FORM, falseAlertGroupOf, hasOutcomeErrors, outcomesFor, toCompleteInput, validateOutcomeForm,
  type OutcomeContext, type OutcomeForm,
} from '@/components/features/farm-owner/work-orders/workOrderOutcome';

const photo = new File(['x'], 'a.jpg', { type: 'image/jpeg' });
const thresholdsContext: OutcomeContext = {
  needsCause: false,
  group: 'thresholds',
  currentValues: { temp_min: 26, temp_max: 31, humidity_min: 75, humidity_max: 95 },
};
const form = (overrides: Partial<OutcomeForm>): OutcomeForm => ({ ...EMPTY_OUTCOME_FORM, ...overrides });

describe('outcomesFor: kết cục được chọn', () => {
  it('phiếu sửa chữa vượt ngưỡng có đủ 4 kết cục', () => {
    expect(outcomesFor({ kind: 'REPAIR', alert_type: 'THRESHOLD_BREACH' }))
      .toEqual(['FIXED', 'FALSE_ALERT', 'DEVICE_DAMAGED', 'NOT_RESOLVED']);
  });

  it('cảnh báo không có tham số chỉnh được thì không có báo động giả; phiếu bảo trì không chọn kết cục', () => {
    expect(outcomesFor({ kind: 'REPAIR', alert_type: 'NODE_OFFLINE' })).toEqual(['FIXED', 'DEVICE_DAMAGED', 'NOT_RESOLVED']);
    expect(outcomesFor({ kind: 'REPAIR', alert_type: null })).not.toContain('FALSE_ALERT');
    expect(outcomesFor({ kind: 'PREVENTIVE', alert_type: 'MAINTENANCE_DUE' })).toEqual([]);
  });

  it('nhóm tham số theo loại cảnh báo', () => {
    expect(falseAlertGroupOf('THRESHOLD_BREACH')).toBe('thresholds');
    // Dự báo do số đo quyết, không kết luận báo sai sau một lần ra nhà
    expect(falseAlertGroupOf('FORECAST_BREACH')).toBeNull();
    expect(falseAlertGroupOf('NOISE_ANOMALY')).toBe('detection');
    expect(falseAlertGroupOf('LOW_RETURN_RATE')).toBe('return_rate_drop');
    expect(falseAlertGroupOf('SENSOR_FAULT')).toBeNull();
  });
});

describe('validateOutcomeForm: trường bắt buộc khớp backend', () => {
  it('báo động giả cần số đo, ít nhất một đề xuất và một ảnh', () => {
    const errors = validateOutcomeForm('FALSE_ALERT', form({}), thresholdsContext);
    expect(errors).toMatchObject({ measuredValue: 'required', proposal: 'proposal', photos: 'photo' });
    const valid = validateOutcomeForm('FALSE_ALERT', form({ measuredValue: '30,5', proposed: { temp_max: '32' }, photos: [photo] }), thresholdsContext);
    expect(hasOutcomeErrors(valid)).toBe(false);
  });

  it('đề xuất ngoài khoảng, không phải số, hoặc đảo cặp tối thiểu tối đa bị báo ở ô đó', () => {
    const outOfRange = validateOutcomeForm('FALSE_ALERT', form({ proposed: { humidity_max: '120', temp_min: 'abc' } }), thresholdsContext);
    expect(outOfRange.proposedKeys).toEqual({ humidity_max: 'range', temp_min: 'number' });
    const reversed = validateOutcomeForm('FALSE_ALERT', form({ proposed: { temp_max: '25' } }), thresholdsContext);
    expect(reversed.proposedKeys).toEqual({ temp_max: 'range' });
    const notInteger = validateOutcomeForm(
      'FALSE_ALERT', form({ proposed: { noise_min_sec: '7.5' } }), { ...thresholdsContext, group: 'detection' },
    );
    expect(notInteger.proposedKeys).toEqual({ noise_min_sec: 'number' });
  });

  it('thiết bị hỏng cần bộ phận, có/không thay, ảnh; đã thay thì cần nguyên nhân như đã sửa', () => {
    const context = { ...thresholdsContext, needsCause: true };
    expect(validateOutcomeForm('DEVICE_DAMAGED', form({}), context)).toMatchObject({ part: 'required', replacedOnSite: 'replaced', photos: 'photo' });
    const replaced = validateOutcomeForm('DEVICE_DAMAGED', form({ part: 'Rơ le', replacedOnSite: true, photos: [photo] }), context);
    expect(replaced.cause).toBe('required');
    const notReplaced = validateOutcomeForm('DEVICE_DAMAGED', form({ part: 'Rơ le', replacedOnSite: false, photos: [photo] }), context);
    expect(hasOutcomeErrors(notReplaced)).toBe(false);
  });

  it('chưa xử lý được cần ghi những gì đã thử; đã xử lý xong cần nguyên nhân khi cảnh báo thiết bị', () => {
    expect(validateOutcomeForm('NOT_RESOLVED', form({ triedNote: '  ' }), thresholdsContext).triedNote).toBe('required');
    expect(validateOutcomeForm('FIXED', form({}), { ...thresholdsContext, needsCause: true }).cause).toBe('required');
    expect(hasOutcomeErrors(validateOutcomeForm('FIXED', form({}), thresholdsContext))).toBe(false);
  });
});

describe('toCompleteInput: mỗi kết cục chỉ gửi trường của nó', () => {
  it('báo động giả gửi số đo và các khoá đã sửa, không gửi nguyên nhân', () => {
    const input = toCompleteInput('FALSE_ALERT', form({
      cause: 'WATER', measuredValue: '30,5', proposed: { temp_max: '32', temp_min: '' }, photos: [photo],
    }));
    expect(input).toEqual({ outcome: 'FALSE_ALERT', measured_value: 30.5, proposed: { temp_max: 32 }, work_note: undefined, photos: [photo] });
  });

  it('thiết bị hỏng chưa thay không gửi nguyên nhân; chưa xử lý được chỉ gửi những gì đã thử', () => {
    expect(toCompleteInput('DEVICE_DAMAGED', form({ cause: 'PUMP', part: ' Bơm ', replacedOnSite: false, photos: [photo] })))
      .toEqual({ outcome: 'DEVICE_DAMAGED', part: 'Bơm', replaced_on_site: false, cause: undefined, work_note: undefined, photos: [photo] });
    expect(toCompleteInput('NOT_RESOLVED', form({ triedNote: 'Đã khởi động lại', photos: [photo] })))
      .toEqual({ outcome: 'NOT_RESOLVED', tried_note: 'Đã khởi động lại', photos: [] });
  });
});
