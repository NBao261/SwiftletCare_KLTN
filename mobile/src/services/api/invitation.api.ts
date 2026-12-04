import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, Invitation, ReceivedInvitation } from '@/types'

// Lời mời của farm (AUTH-FR-005, 010, Report 3 §6.4): chỉ Primary Owner xem được (đồng sở hữu 403); lời mời PENDING quá hạn
// backend trả là EXPIRED, không bao giờ trả token
export const invitationApi = {
  listPending: (farmId: string) =>
    apiClient.get<ApiResponse<Invitation[]>>(ENDPOINTS.FARM_INVITATIONS(farmId), { params: { status: 'PENDING' } }),
  // Lời mời gửi tới chính người đăng nhập: chỉ PENDING, chưa hết hạn, farm còn tồn tại
  received: () => apiClient.get<ApiResponse<ReceivedInvitation[]>>(ENDPOINTS.INVITATIONS_RECEIVED),
  // Chấp nhận: phải đăng nhập đúng email được mời (403 nếu sai), 409 khi đã trả lời hoặc hết hạn, 404 khi farm đã xoá
  accept: (token: string) => apiClient.post<ApiResponse<unknown>>(ENDPOINTS.INVITATION_ACCEPT(token)),
  decline: (token: string) => apiClient.post<ApiResponse<unknown>>(ENDPOINTS.INVITATION_DECLINE(token)),
}
