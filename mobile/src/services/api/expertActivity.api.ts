import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type {
  ApiResponse,
  CoefficientProposal,
  ExpertActivityEntry,
  ExpertQueue,
  ExpertReminder,
  ExpertReminderKind,
  ParameterReview,
} from '@/types'

// Tham số trang chung của các danh sách hoạt động chuyên gia (api-spec Page, Limit)
export interface ExpertActivityPageParams {
  farmId: string
  page?: number
  limit?: number
  status?: string
  // Một loại hành động của lịch sử quyết định (enum type của GET /expert-activity)
  type?: string
  // Chỉ quyết định ở một nhà (lịch sử quyết định lọc tới nhà, như web)
  houseId?: string
}

function toQuery({ farmId, page, limit, status, type, houseId }: ExpertActivityPageParams): Record<string, string> {
  return {
    farmId,
    ...(page ? { page: String(page) } : {}),
    ...(limit ? { limit: String(limit) } : {}),
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
    ...(houseId ? { houseId } : {}),
  }
}

// Hoạt động chuyên gia trên một farm (EXPERT-FR-009/010/011)
export const expertActivityApi = {
  // Lịch sử quyết định, mới nhất trước
  listActivity: (params: ExpertActivityPageParams) =>
    apiClient.get<ApiResponse<ExpertActivityEntry[]>>(ENDPOINTS.EXPERT_ACTIVITY, { params: toQuery(params) }),

  // Thay đổi ngưỡng, hệ số của Farm Owner chờ chuyên gia (farm có chuyên gia)
  listReviews: (params: ExpertActivityPageParams) =>
    apiClient.get<ApiResponse<ParameterReview[]>>(ENDPOINTS.EXPERT_REVIEWS, { params: toQuery(params) }),

  // Gợi ý hệ số Farm Owner đã gửi chuyên gia
  listProposals: (params: ExpertActivityPageParams) =>
    apiClient.get<ApiResponse<CoefficientProposal[]>>(ENDPOINTS.EXPERT_PROPOSALS, { params: toQuery(params) }),

  // Farm Owner gửi gợi ý hiện tại của zone cho chuyên gia; server tự tính gợi ý. Farm chưa có chuyên gia hoặc không có
  // gợi ý thì 409
  submitProposal: (zoneId: string) =>
    apiClient.post<ApiResponse<CoefficientProposal>>(ENDPOINTS.EXPERT_PROPOSALS, { zoneId }),

  // Farm Owner nhắc chuyên gia một việc chỉ chuyên gia làm (BR-22), mỗi việc một lần. Việc đã xong, chu kỳ còn mở, farm chưa có
  // chuyên gia hoặc đã nhắc thì 409
  remindExpert: (kind: ExpertReminderKind, id: string) =>
    apiClient.post<ApiResponse<ExpertReminder>>(ENDPOINTS.EXPERT_REMINDERS, { kind, id }),

  // Việc đang chờ chuyên gia của một farm: mỗi nhóm có tổng số và tối đa 5 việc đầu (chỉ chuyên gia)
  getQueue: (farmId: string) => apiClient.get<ApiResponse<ExpertQueue>>(ENDPOINTS.EXPERT_QUEUE, { params: { farmId } }),

  // Chuyên gia chấp nhận hoặc hoàn nguyên thay đổi của chủ trại; mục đã đóng thì 409
  acceptReview: (reviewId: string) =>
    apiClient.put<ApiResponse<ParameterReview>>(ENDPOINTS.EXPERT_REVIEW_ACCEPT(reviewId)),
  revertReview: (reviewId: string) =>
    apiClient.put<ApiResponse<ParameterReview>>(ENDPOINTS.EXPERT_REVIEW_REVERT(reviewId)),

  // Chuyên gia duyệt hoặc từ chối (ghi chú bắt buộc) gợi ý hệ số chủ trại đã gửi; đề xuất đã đóng thì 409
  approveProposal: (proposalId: string) =>
    apiClient.put<ApiResponse<CoefficientProposal>>(ENDPOINTS.EXPERT_PROPOSAL_APPROVE(proposalId)),
  rejectProposal: (proposalId: string, note: string) =>
    apiClient.put<ApiResponse<CoefficientProposal>>(ENDPOINTS.EXPERT_PROPOSAL_REJECT(proposalId), { note }),
}
