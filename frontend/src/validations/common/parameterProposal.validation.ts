// Kiểm giá trị đề xuất sửa tham số: khoảng hợp lệ như trang chỉnh tham số, cặp tối thiểu nhỏ hơn tối đa
import { parameterLimitOf, type ProposalGroup } from '@/constants/tuningLimits';

export type ProposalValueError = 'number' | 'range';

// Ngưỡng có cặp tối thiểu, tối đa: tối thiểu phải nhỏ hơn tối đa
const MIN_MAX_PAIRS: Array<[string, string]> = [['temp_min', 'temp_max'], ['humidity_min', 'humidity_max']];

// Ô trống → null, gõ sai → NaN; nhận cả dấu phẩy thập phân
export function parseParameterInput(raw: string): number | null {
  if (raw.trim() === '') return null;
  const value = Number(raw.trim().replace(',', '.'));
  return Number.isFinite(value) ? value : Number.NaN;
}

// Ô đã gõ: khoá → số (NaN khi gõ sai)
export function filledProposals(proposed: Record<string, string>): Map<string, number> {
  const filled = new Map<string, number>();
  for (const [key, raw] of Object.entries(proposed)) {
    const value = parseParameterInput(raw);
    if (value !== null) filled.set(key, value);
  }
  return filled;
}

// Lỗi từng ô theo khoá; currentValues để kiểm cặp khi chỉ sửa một đầu
export function proposalValueErrors(
  proposed: Record<string, string>, group: ProposalGroup, currentValues: Record<string, number>,
): Record<string, ProposalValueError> {
  const errors: Record<string, ProposalValueError> = {};
  const filled = filledProposals(proposed);
  for (const [key, value] of filled) {
    const limit = parameterLimitOf(group, key);
    if (Number.isNaN(value)) errors[key] = 'number';
    else if (limit && (value < limit.min || value > limit.max)) errors[key] = 'range';
    else if (limit?.integer && !Number.isInteger(value)) errors[key] = 'number';
  }
  if (group !== 'thresholds') return errors;
  // Cặp đảo thì báo ở ô vừa sửa
  for (const [minKey, maxKey] of MIN_MAX_PAIRS) {
    if (!filled.has(minKey) && !filled.has(maxKey)) continue;
    if (errors[minKey] || errors[maxKey]) continue;
    const minValue = filled.get(minKey) ?? currentValues[minKey];
    const maxValue = filled.get(maxKey) ?? currentValues[maxKey];
    // Thiếu một đầu (đề xuất chỉ có khoá của một chỉ số, zone chưa tải): để backend kiểm
    if (minValue === undefined || maxValue === undefined || minValue < maxValue) continue;
    errors[filled.has(minKey) ? minKey : maxKey] = 'range';
  }
  return errors;
}
