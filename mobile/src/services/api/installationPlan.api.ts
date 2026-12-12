import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, InstallationPlan, InstallationPlanInput, InstallationReportInput } from '@/types'
import { buildPhotoPart } from '@/utils/workOrder.utils'

// Một trang đủ cho kế hoạch đang mở và kế hoạch đã xong gần nhất của một nhà (backend trả mới cập nhật trước)
const PLANS_PER_HOUSE = 20
// Số kế hoạch đọc để gợi ý mục checklist, cùng PAGE_LIMIT của web (frontend/src/hooks/shared/useInstallationPlans.ts)
const RECENT_PLANS_LIMIT = 100

// API kế hoạch lắp đặt (FARM-FR-016…021)
export const installationPlanApi = {
  listByHouse: (houseId: string) =>
    apiClient.get<ApiResponse<InstallationPlan[]>>(ENDPOINTS.INSTALLATION_PLANS, {
      params: { houseId, page: 1, limit: PLANS_PER_HOUSE },
    }),

  // Kế hoạch của mọi nhà (trang đầu, như web): lấy mục checklist đã dùng để gợi ý khi lập kế hoạch mới
  listRecent: () =>
    apiClient.get<ApiResponse<InstallationPlan[]>>(ENDPOINTS.INSTALLATION_PLANS, {
      params: { page: 1, limit: RECENT_PLANS_LIMIT },
    }),

  // Lập ở DRAFT; nhà đã có kế hoạch chưa xong hoặc Zone đã có Bộ điều khiển thì 409
  create: (houseId: string, input: InstallationPlanInput) =>
    apiClient.post<ApiResponse<InstallationPlan>>(ENDPOINTS.INSTALLATION_PLANS, { house_id: houseId, ...input }),

  // Chỉ sửa kế hoạch nháp (khác → 409)
  update: (planId: string, input: InstallationPlanInput) =>
    apiClient.put<ApiResponse<InstallationPlan>>(ENDPOINTS.INSTALLATION_PLAN(planId), input),

  // DRAFT → SUBMITTED, báo Quản trị viên
  submit: (planId: string) => apiClient.post<ApiResponse<InstallationPlan>>(ENDPOINTS.INSTALLATION_PLAN_SUBMIT(planId)),

  // Huỷ khi chưa nhận máy; đã nhận máy (INSTALLING) → 409
  cancel: (planId: string, reason: string) =>
    apiClient.post<ApiResponse<InstallationPlan>>(ENDPOINTS.INSTALLATION_PLAN_CANCEL(planId), { reason }),

  // Nhận một máy theo mã trên nhãn: backend mở phiếu lắp đặt; nhãn không thuộc kế hoạch → 409 DEVICE_NOT_IN_PLAN
  receive: (planId: string, deviceId: string) =>
    apiClient.post<ApiResponse<InstallationPlan>>(ENDPOINTS.INSTALLATION_PLAN_RECEIVE(planId), { deviceId }),

  // Báo máy thiếu hay hỏng khi nhận (multipart): dòng chuyển sang chờ máy thay
  report: (planId: string, { index, problem, note, photo }: InstallationReportInput) => {
    const form = new FormData()
    form.append('index', String(index))
    form.append('problem', problem)
    if (note) form.append('note', note)
    if (photo) form.append('photo', buildPhotoPart(photo, `installation-${index + 1}`))
    return apiClient.post<ApiResponse<InstallationPlan>>(ENDPOINTS.INSTALLATION_PLAN_REPORT(planId), form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}
