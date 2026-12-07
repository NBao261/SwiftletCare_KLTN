import api from '@/lib/axios';
import type { ApiResponse } from '@/types';
import type {
  ParameterReview,
  CoefficientProposal,
  ParameterReviewsQueryParams,
  CoefficientProposalsQueryParams,
} from '@/types/expert/reviews.types';

// API gọi các endpoint duyệt thay đổi tham số và đề xuất hệ số mờ
export const reviewsApi = {
  // Danh sách mục duyệt thay đổi tham số
  listReviews: (parameters: ParameterReviewsQueryParams) =>
    api.get<ApiResponse<ParameterReview[]>>('/expert-activity/reviews', { params: parameters }),

  // Chuyên gia chấp thuận thay đổi tham số của Farm Owner
  acceptReview: (reviewId: string) =>
    api.put<ApiResponse<ParameterReview>>(`/expert-activity/reviews/${reviewId}/accept`),

  // Chuyên gia hoàn nguyên tham số về giá trị ban đầu
  revertReview: (reviewId: string) =>
    api.put<ApiResponse<ParameterReview>>(`/expert-activity/reviews/${reviewId}/revert`),

  // Áp một đề xuất tham số; values thay số đề xuất (đề xuất do cảnh báo giả lặp lại bắt buộc có)
  applyProposal: (reviewId: string, values?: Record<string, number>) =>
    api.put<ApiResponse<ParameterReview>>(`/expert-activity/reviews/${reviewId}/apply`, values ? { values } : {}),

  // Bác một đề xuất tham số kèm lý do bắt buộc
  rejectReviewProposal: (reviewId: string, note: string) =>
    api.put<ApiResponse<ParameterReview>>(`/expert-activity/reviews/${reviewId}/reject`, { note }),

  // Danh sách đề xuất hệ số mờ
  listProposals: (parameters: CoefficientProposalsQueryParams) =>
    api.get<ApiResponse<CoefficientProposal[]>>('/expert-activity/proposals', { params: parameters }),

  // Farm Owner gửi gợi ý hệ số cho Chuyên gia duyệt
  submitProposal: (zoneId: string) =>
    api.post<ApiResponse<CoefficientProposal>>('/expert-activity/proposals', { zoneId }),

  // Duyệt và áp dụng đề xuất hệ số: chuyên gia, hoặc Chủ nhà yến khi trang trại chưa có chuyên gia
  approveProposal: (proposalId: string) =>
    api.put<ApiResponse<CoefficientProposal>>(`/expert-activity/proposals/${proposalId}/approve`),

  // Từ chối đề xuất hệ số kèm lý do bắt buộc, cùng quyền với duyệt
  rejectProposal: (proposalId: string, note: string) =>
    api.put<ApiResponse<CoefficientProposal>>(`/expert-activity/proposals/${proposalId}/reject`, { note }),

  // Áp dụng gợi ý trực tiếp khi Farm chưa có chuyên gia hoặc do Chuyên gia trực tiếp thực hiện
  applySuggestion: (zoneId: string) =>
    api.post<ApiResponse<unknown>>(`/farms/zones/${zoneId}/fuzzy-tuning/apply-suggestion`),
};
