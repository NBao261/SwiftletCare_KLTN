import api from '@/lib/axios'
import type { ApiResponse, ReplacementRequest, ReplacementRequestStatus } from '@/types'

export interface ListReplacementRequestsQuery {
  status?: ReplacementRequestStatus
  page?: number
  limit?: number
}

// Yêu cầu máy thay: backend sắp yêu cầu cũ nhất trước
export const replacementRequestsApi = {
  list: (query?: ListReplacementRequestsQuery) =>
    api.get<ApiResponse<ReplacementRequest[]>>('/admin/replacement-requests', { params: query }),

  // 409 khi phiếu không còn chờ máy, máy khác loại, đã thu hồi, đang dùng hay đã cấp nơi khác
  allocate: (workOrderId: string, provisionedDeviceId: string) =>
    api.post<ApiResponse<{ work_order_id: string; allocated_device_id: string; allocated_at: string }>>(
      `/admin/replacement-requests/${workOrderId}/allocate`, { provisionedDeviceId },
    ),
}
