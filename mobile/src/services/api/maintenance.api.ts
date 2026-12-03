import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, MaintenanceBasis, MaintenanceEquipment, MaintenancePlan, MaintenancePlanState } from '@/types'

// Bộ lọc danh sách kế hoạch bảo trì
export interface MaintenancePlanListParams {
  farmId?: string
  houseId?: string
  state?: MaintenancePlanState
  page?: number
  limit?: number
}

// Thân PUT /maintenance/plans/{id}: chu kỳ, checklist, nguồn, ghi chú (việc bảo trì và cách tính hạn không đổi được)
export interface MaintenancePlanFields {
  interval: number
  checklist_template: string[]
  source: string
  note?: string
}

// Thân POST /maintenance/plans (api-spec MaintenancePlanInput)
export interface CreateMaintenancePlanInput extends MaintenancePlanFields {
  house_id: string
  equipment: MaintenanceEquipment
  basis: MaintenanceBasis
}

// Bỏ trường trống để không gửi "undefined" lên query
function toQuery(params: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  )
}

// API bảo trì phòng ngừa (OPS-FR-005…008, G-22): Farm Owner, Domain Expert xem kế hoạch của các farm mình, Farm Technician của nhà
// được giao. Farm Owner tạo, sửa, xoá kế hoạch; chuyên gia góp ý
export const maintenanceApi = {
  // Kế hoạch DUE và OVERDUE, quá hạn trước, kèm Work Order phòng ngừa đang mở (OPS-FR-006); không phân trang
  listDue: (params: { farmId?: string; houseId?: string } = {}) =>
    apiClient.get<ApiResponse<MaintenancePlan[]>>(ENDPOINTS.MAINTENANCE_DUE, { params: toQuery(params) }),

  // Mọi kế hoạch còn dùng (RETIRED chỉ hiện khi lọc state=RETIRED), phân trang theo meta
  listPlans: (params: MaintenancePlanListParams) =>
    apiClient.get<ApiResponse<MaintenancePlan[]>>(ENDPOINTS.MAINTENANCE_PLANS, { params: toQuery(params) }),

  // Nhà đã có kế hoạch chưa xoá cho việc bảo trì này thì 409; cặp việc / cách tính sai thì 422
  createPlan: (input: CreateMaintenancePlanInput) =>
    apiClient.post<ApiResponse<MaintenancePlan>>(ENDPOINTS.MAINTENANCE_PLANS, input),

  // Kế hoạch đã xoá thì 409; kế hoạch theo lịch tính lại hạn từ lần bảo trì gần nhất
  updatePlan: (planId: string, fields: MaintenancePlanFields) =>
    apiClient.put<ApiResponse<MaintenancePlan>>(ENDPOINTS.MAINTENANCE_PLAN(planId), fields),

  // Chuyển RETIRED: không đến hạn nữa, lịch sử giữ lại, phiếu phòng ngừa chưa báo xong bị huỷ
  retirePlan: (planId: string) => apiClient.delete<ApiResponse<MaintenancePlan>>(ENDPOINTS.MAINTENANCE_PLAN(planId)),

  // Chuyên gia góp ý chu kỳ hoặc checklist (tối đa 1000 ký tự); chủ trại được báo, kế hoạch không đổi
  addComment: (planId: string, text: string) =>
    apiClient.post<ApiResponse<MaintenancePlan>>(ENDPOINTS.MAINTENANCE_PLAN_COMMENTS(planId), { text }),
}
