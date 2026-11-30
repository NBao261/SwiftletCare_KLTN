import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, InAppNotification } from '@/types'

// API thông báo trong ứng dụng (EXPERT-FR-006/007)
export const notificationApi = {
  list: (params?: Record<string, string>) =>
    apiClient.get<ApiResponse<InAppNotification[]>>(ENDPOINTS.NOTIFICATIONS, { params }),

  markRead: (notificationId: string) =>
    apiClient.put<ApiResponse<InAppNotification>>(ENDPOINTS.NOTIFICATION_READ(notificationId)),

  markAllRead: () => apiClient.put(ENDPOINTS.NOTIFICATIONS_READ_ALL),

  // Xoá các thông báo đã chọn (1–100 id); backend chỉ xoá cái đã đọc, id chưa đọc bị bỏ qua
  deleteRead: (ids: string[]) =>
    apiClient.delete<ApiResponse<{ deleted: number }>>(ENDPOINTS.NOTIFICATIONS, { data: { ids } }),

  // Xoá mọi thông báo đã đọc
  deleteAllRead: () => apiClient.delete<ApiResponse<{ deleted: number }>>(ENDPOINTS.NOTIFICATIONS_READ),
}
