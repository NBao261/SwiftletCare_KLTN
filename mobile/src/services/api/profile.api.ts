import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, ConfigProfile, ConfigProfileApplyResult, ConfigProfileInput, ConfigProfileStatus } from '@/types'

// API hồ sơ cấu hình (EXPERT-FR-014, 015)
export const profileApi = {
  // Hồ sơ của farm, mới sửa trước; status lọc theo trạng thái
  list: (farmId: string, status: ConfigProfileStatus | undefined, page: number, limit: number) =>
    apiClient.get<ApiResponse<ConfigProfile[]>>(ENDPOINTS.PROFILES, { params: { farmId, status, page, limit } }),
  getDetail: (profileId: string) => apiClient.get<ApiResponse<ConfigProfile>>(ENDPOINTS.PROFILE_DETAIL(profileId)),
  // Soạn hồ sơ DRAFT
  create: (farmId: string, input: ConfigProfileInput) =>
    apiClient.post<ApiResponse<ConfigProfile>>(ENDPOINTS.PROFILES, { farm_id: farmId, ...input }),
  // Sửa hồ sơ DRAFT: thay toàn bộ nội dung (nhóm không gửi thì bỏ khỏi hồ sơ)
  update: (profileId: string, input: ConfigProfileInput) =>
    apiClient.put<ApiResponse<ConfigProfile>>(ENDPOINTS.PROFILE_DETAIL(profileId), input),
  // Chuyên gia duyệt DRAFT → APPROVED, lưu trữ APPROVED → ARCHIVED
  approve: (profileId: string) => apiClient.post<ApiResponse<ConfigProfile>>(ENDPOINTS.PROFILE_APPROVE(profileId)),
  archive: (profileId: string) => apiClient.post<ApiResponse<ConfigProfile>>(ENDPOINTS.PROFILE_ARCHIVE(profileId)),
  // Chủ trại áp hồ sơ đã duyệt cho các nhà: mọi zone của các nhà nhận giá trị và một phiên bản cấu hình mới
  apply: (profileId: string, houseIds: string[]) =>
    apiClient.post<ApiResponse<ConfigProfileApplyResult>>(ENDPOINTS.PROFILE_APPLY(profileId), { house_ids: houseIds }),
}
