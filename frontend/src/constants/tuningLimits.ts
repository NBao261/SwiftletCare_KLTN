import { THRESHOLD_KEYS } from '@/constants/thresholds';
import { THRESHOLD_LIMITS } from '@/validations/common/threshold.validation';
import type { DetectionTuning } from '@/types';

// Khoảng hợp lệ của một tham số; integer = backend chỉ nhận số nguyên
export interface ParameterLimit {
  min: number;
  max: number;
  integer?: boolean;
}

// 5 tham số phát hiện của Zone: khớp DETECTION_TUNING_LIMITS và DEFAULT_DETECTION_TUNING của backend
export const DETECTION_TUNING_LIMITS: Record<keyof DetectionTuning, ParameterLimit> = {
  noise_margin_db: { min: 5, max: 30 },
  noise_min_sec: { min: 5, max: 15, integer: true },
  pump_dry_on_sec: { min: 120, max: 900, integer: true },
  pump_dry_min_rise_pct: { min: 0.5, max: 10 },
  speaker_drop_pct: { min: 30, max: 90, integer: true },
};

export const DEFAULT_DETECTION_TUNING: Required<DetectionTuning> = {
  noise_margin_db: 15,
  noise_min_sec: 10,
  pump_dry_on_sec: 300,
  pump_dry_min_rise_pct: 2,
  speaker_drop_pct: 70,
};

// Mức giảm tỷ lệ chim về của nhà yến: khớp BIRD_COUNT_TUNING_LIMITS của backend
export const RETURN_RATE_DROP_LIMIT: ParameterLimit = { min: 5, max: 50 };
export const DEFAULT_RETURN_RATE_DROP_PCT = 20;

// Nhóm tham số của một đề xuất từ hiện trường
export type ProposalGroup = 'thresholds' | 'detection' | 'return_rate_drop';

export function parameterKeysOf(group: ProposalGroup): string[] {
  if (group === 'thresholds') return [...THRESHOLD_KEYS];
  if (group === 'detection') return Object.keys(DETECTION_TUNING_LIMITS);
  return ['return_rate_drop_pct'];
}

export function parameterLimitOf(group: ProposalGroup, key: string): ParameterLimit | undefined {
  if (group === 'thresholds') return THRESHOLD_LIMITS[key as keyof typeof THRESHOLD_LIMITS];
  if (group === 'detection') return DETECTION_TUNING_LIMITS[key as keyof typeof DETECTION_TUNING_LIMITS];
  return key === 'return_rate_drop_pct' ? RETURN_RATE_DROP_LIMIT : undefined;
}
