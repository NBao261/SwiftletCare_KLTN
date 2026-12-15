import api from '@/lib/axios'
import type { ApiResponse, InstallationPlan, InstallationPlanStatus, InstallationProblem } from '@/types'

export interface InstallationPlanInput {
  zones: Array<{ zone_id: string; controllers: number }>
  cameras: number
  note?: string
  extra_checklist?: string[]
  skip_checklist?: { SENSOR: number[]; CAMERA: number[] }
}

export interface ListInstallationPlansQuery {
  houseId?: string
  status?: InstallationPlanStatus
  page?: number
  limit?: number
}

// Kế hoạch lắp đặt (FARM-FR-016…021): Chủ nhà yến lập, Quản trị viên cấp máy, Chủ nhà yến và Kỹ thuật viên nhận; chuyên gia 403
export const installationPlansApi = {
  // Quản trị viên lọc DRAFT → 400
  list: (query?: ListInstallationPlansQuery) =>
    api.get<ApiResponse<InstallationPlan[]>>('/installation-plans', { params: query }),
  get: (id: string) => api.get<ApiResponse<InstallationPlan>>(`/installation-plans/${id}`),
  // 409 khi nhà đã có kế hoạch chưa xong
  create: (input: InstallationPlanInput & { house_id: string }) =>
    api.post<ApiResponse<InstallationPlan>>('/installation-plans', input),
  // Chỉ khi DRAFT
  update: (id: string, input: InstallationPlanInput) =>
    api.put<ApiResponse<InstallationPlan>>(`/installation-plans/${id}`, input),
  submit: (id: string) => api.post<ApiResponse<InstallationPlan>>(`/installation-plans/${id}/submit`),
  cancel: (id: string, reason: string) =>
    api.post<ApiResponse<InstallationPlan>>(`/installation-plans/${id}/cancel`, { reason }),
  // Quản trị viên trả về Chủ nhà yến sửa: SUBMITTED → DRAFT
  returnPlan: (id: string, reason: string) =>
    api.post<ApiResponse<InstallationPlan>>(`/installation-plans/${id}/return`, { reason }),
  // snake_case như api-spec; cũng là cách cấp máy thay cho dòng REPLACEMENT_REQUESTED
  allocate: (id: string, items: Array<{ index: number; provisioned_device_id: string }>) =>
    api.post<ApiResponse<InstallationPlan>>(`/installation-plans/${id}/allocate`, { items }),
  // 409 DEVICE_NOT_IN_PLAN khi nhãn không thuộc kế hoạch
  receive: (id: string, deviceId: string) =>
    api.post<ApiResponse<InstallationPlan>>(`/installation-plans/${id}/receive`, { deviceId }),
  // DEFECTIVE cần ảnh
  report: (id: string, input: { index: number; problem: InstallationProblem; note?: string; photo?: File }) => {
    const form = new FormData()
    form.append('index', String(input.index))
    form.append('problem', input.problem)
    if (input.note) form.append('note', input.note)
    if (input.photo) form.append('photo', input.photo)
    return api.post<ApiResponse<InstallationPlan>>(`/installation-plans/${id}/report`, form, { timeout: 60_000 })
  },
}
