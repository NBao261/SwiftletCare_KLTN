// reviews.types.ts: Types cho mục duyệt tham số và đề xuất hệ số mờ

// theo Zone, theo nhà hoặc theo camera
export type ParameterReviewGroup =
  | 'thresholds' | 'fuzzy' | 'detection'
  | 'return_rate_drop' | 'health_levels' | 'counting_schedule' | 'counting_ring';

// PROPOSED, REJECTED: chỉ đề xuất
export type ParameterReviewStatus = 'PENDING_REVIEW' | 'ACCEPTED' | 'REVERTED' | 'ADJUSTED' | 'PROPOSED' | 'REJECTED';

// CHANGE: thay đổi đã áp (mục cũ không có trường này); PROPOSAL: đề xuất chưa áp
export type ParameterReviewKind = 'CHANGE' | 'PROPOSAL';

// Ai mở đề xuất: từ phiếu công việc (chủ nhà yến, kỹ thuật viên) hoặc hệ thống khi cảnh báo giả lặp lại
export type ParameterReviewSource = 'OWNER' | 'TECHNICIAN' | 'FALSE_ALERT_REVIEW';

// Một cảnh báo hệ thống đã đếm khi mở đề xuất cảnh báo giả; false_by trống là cảnh báo không giả
export interface FalseAlertEvidence {
  alert_id: string;
  at: string;
  title: string;
  false_by?: 'REJECTED' | 'NOTHING_UNUSUAL' | 'FALSE_ALERT' | null;
  reading?: Record<string, unknown> | null;
}

export interface ParameterReview {
  _id: string;
  target_id?: string;
  zone_id?: string;
  house_id?: string;
  camera_node_id?: string;
  farm_id: string;
  group: ParameterReviewGroup;
  old_values: Record<string, unknown>;
  new_values: Record<string, unknown>;
  status: ParameterReviewStatus;
  kind?: ParameterReviewKind;
  source?: ParameterReviewSource | null;
  work_order_id?: string | null;
  alert_id?: string | null;
  evidence?: FalseAlertEvidence[] | null;
  // Lý do bác đề xuất
  note?: string | null;
  // Trống khi hệ thống mở đề xuất
  changed_by?: string | { _id: string; full_name?: string; email?: string } | null;
  reviewed_by?: string | { _id: string; full_name?: string; email?: string } | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type CoefficientProposalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED' | 'SUPERSEDED';

// Dự đoán đóng cắt trong 24 giờ: mỗi relay và chu kỳ ngắn, hiện tại / gợi ý (BR-48)
export interface SwitchingPredicted {
  switches_misting_now?: number;
  switches_misting_suggested?: number;
  switches_ventilation_now?: number;
  switches_ventilation_suggested?: number;
  short_cycles_now?: number;
  short_cycles_suggested?: number;
}

export interface FuzzyPredictedImpact extends SwitchingPredicted {
  in_range_now?: number;
  in_range_suggested?: number;
  misting_now?: number;
  misting_suggested?: number;
  in_range_pct?: number;
  fan_runtime_pct?: number;
  misting_runtime_pct?: number;
}

export interface CoefficientProposal {
  _id: string;
  zone_id: string;
  farm_id: string;
  // Trống khi rà soát đóng cắt mở
  submitted_by: string | { _id: string; full_name?: string; email?: string } | null;
  // Bản ghi cũ không có là OWNER
  source?: 'OWNER' | 'SWITCHING_REVIEW' | null;
  // SWITCHING_REVIEW: ngày được rà soát, yyyy-mm-dd giờ Việt Nam
  review_date?: string | null;
  suggested_values: {
    fuzzy_humidity_band?: number;
    fuzzy_temp_band?: number;
    fuzzy_fan_dry_level?: number;
    fuzzy_window_sec?: number;
    fuzzy_input_filter?: boolean;
    [key: string]: unknown;
  };
  current_values: {
    fuzzy_humidity_band?: number;
    fuzzy_temp_band?: number;
    fuzzy_fan_dry_level?: number;
    fuzzy_window_sec?: number;
    fuzzy_input_filter?: boolean;
    [key: string]: unknown;
  };
  predicted?: FuzzyPredictedImpact | null;
  status: CoefficientProposalStatus;
  note?: string | null;
  decided_by?: string | { _id: string; full_name?: string; email?: string } | null;
  decided_at?: string | null;
  created_at: string;
}

export interface ParameterReviewsQueryParams {
  farmId: string;
  zoneId?: string;
  status?: ParameterReviewStatus;
  kind?: ParameterReviewKind;
  page?: number;
  limit?: number;
}

export interface CoefficientProposalsQueryParams {
  farmId: string;
  zoneId?: string;
  status?: CoefficientProposalStatus;
  page?: number;
  limit?: number;
}

export interface ReviewsResponse<T> {
  success: boolean;
  data: T[];
  meta?: {
    total: number;
    page: number;
    limit: number;
  };
}
