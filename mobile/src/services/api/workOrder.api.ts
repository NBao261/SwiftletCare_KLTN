import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, ChecklistItemInput, CompleteWorkOrderInput, OpsMetrics, WorkOrder, WorkOrderStatus } from '@/types'
import { buildPhotoPart } from '@/utils/workOrder.utils'

// Bộ lọc GET /work-orders: assigneeId 'me' = Work Order giao cho chính người gọi; open 'true' = chưa đóng, chưa huỷ
export interface WorkOrderListParams {
  farmId?: string
  houseId?: string
  // Phiếu của một thiết bị (_id bộ điều khiển hoặc camera, FARM-FR-015)
  nodeId?: string
  alertId?: string
  assigneeId?: string
  status?: WorkOrderStatus
  open?: 'true' | 'false'
  page?: number
  limit?: number
}

// Tham số GET /work-orders/metrics: farm bắt buộc, nhà tuỳ chọn, khoảng [from, to) dạng ISO
export interface OpsMetricsParams {
  farmId: string
  houseId?: string
  from: string
  to: string
}

// Bỏ trường trống để không gửi "undefined" lên query
function toQuery(params: WorkOrderListParams | OpsMetricsParams): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => [key, String(value)]),
  )
}

// Thân POST /work-orders: Farm Owner mở phiếu sửa chữa bằng tay (OPS-FR-001), có thể gắn cảnh báo
export interface CreateWorkOrderInput {
  houseId: string
  title: string
  description?: string
  alertId?: string
}

// API Work Order sửa chữa (OPS-FR-001…004, G-21). Farm Technician chỉ thấy và làm Work Order của nhà được giao (nhà khác 403);
// mở tay, duyệt, mở lại, huỷ, giao lại chỉ Farm Owner
export const workOrderApi = {
  // Mới mở trước, phân trang theo meta
  list: (params: WorkOrderListParams) =>
    apiClient.get<ApiResponse<WorkOrder[]>>(ENDPOINTS.WORK_ORDERS, { params: toQuery(params) }),

  // MTTA, MTTR (phút) và tỷ lệ bảo trì đúng hạn của farm hoặc một nhà (OPS-FR-009, BR-40); kỹ thuật viên 403
  metrics: (params: OpsMetricsParams) =>
    apiClient.get<ApiResponse<OpsMetrics>>(ENDPOINTS.WORK_ORDER_METRICS, { params: toQuery(params) }),

  // Chi tiết kèm photo_urls (URL tạm 1 giờ) và lịch sử trạng thái
  getDetail: (workOrderId: string) => apiClient.get<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_DETAIL(workOrderId)),

  // OPEN → IN_PROGRESS; trạng thái khác 409
  start: (workOrderId: string) => apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_START(workOrderId)),

  // IN_PROGRESS → VERIFYING (BR-41), không gắn cảnh báo thì AWAITING_APPROVAL. Có ảnh thì gửi multipart (field photos, tối đa 5),
  // không thì JSON; thiếu nguyên nhân của cảnh báo thiết bị thì 422 (ALERT-FR-018)
  // Kết cục (OPS-FR-010) gửi kèm trường của nó; multipart gửi đề xuất dạng proposed[khoá], không gửi chuỗi JSON (api-spec)
  complete: (workOrderId: string, input: CompleteWorkOrderInput) => {
    const url = ENDPOINTS.WORK_ORDER_DONE(workOrderId)
    const fields = {
      outcome: input.outcome,
      cause: input.cause,
      work_note: input.workNote,
      measured_value: input.measuredValue,
      proposed: input.proposed,
      part: input.part,
      replaced_on_site: input.replacedOnSite,
      tried_note: input.triedNote,
    }
    if (input.photos.length === 0) return apiClient.post<ApiResponse<WorkOrder>>(url, fields)
    const form = new FormData()
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue
      if (key === 'proposed' && typeof value === 'object') {
        for (const [parameter, number] of Object.entries(value)) form.append(`proposed[${parameter}]`, String(number))
      } else {
        form.append(key, String(value))
      }
    }
    input.photos.forEach((photo, index) => form.append('photos', buildPhotoPart(photo, `work-order-${index + 1}`)))
    return apiClient.post<ApiResponse<WorkOrder>>(url, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },

  // Nhận máy thay bằng mã trên nhãn (OPS-FR-011): WAITING_PARTS → IN_PROGRESS; nhãn không phải máy đã cấp thì 409
  receiveReplacement: (workOrderId: string, deviceId: string) =>
    apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_REPLACEMENT_RECEIVE(workOrderId), { deviceId }),

  // Ghi một mục checklist của Work Order phòng ngừa đang IN_PROGRESS (OPS-FR-007): DEFECT mở một Work Order sửa chữa; ghi lại cùng
  // mục thì thay kết quả. Có ảnh thì gửi multipart (field photo), không thì JSON; trạng thái khác 409
  recordChecklistItem: (workOrderId: string, { itemIndex, result, note, photo }: ChecklistItemInput) => {
    const url = ENDPOINTS.WORK_ORDER_CHECKLIST(workOrderId)
    if (!photo) return apiClient.put<ApiResponse<WorkOrder>>(url, { item_index: itemIndex, result, note })
    const form = new FormData()
    form.append('item_index', String(itemIndex))
    form.append('result', result)
    if (note) form.append('note', note)
    form.append('photo', buildPhotoPart(photo, `checklist-${itemIndex + 1}`))
    return apiClient.put<ApiResponse<WorkOrder>>(url, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },

  // Mở phiếu bằng tay, giao cho kỹ thuật viên chính của nhà (không có thì chủ trại xử lý); cảnh báo đã có phiếu đang mở thì 409
  create: ({ houseId, title, description, alertId }: CreateWorkOrderInput) =>
    apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDERS, {
      house_id: houseId,
      title,
      description: description || undefined,
      alert_id: alertId,
    }),

  // AWAITING_APPROVAL → CLOSED, đóng cả cảnh báo gắn kèm; trạng thái khác 409
  approve: (workOrderId: string) => apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_APPROVE(workOrderId)),

  // Về IN_PROGRESS kèm ghi chú của chủ trại (bắt buộc)
  reopen: (workOrderId: string, note: string) =>
    apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_REOPEN(workOrderId), { note }),

  // Huỷ phiếu chưa đóng kèm lý do (bắt buộc)
  cancel: (workOrderId: string, reason: string) =>
    apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_CANCEL(workOrderId), { reason }),

  // Giao cho một kỹ thuật viên của nhà; người không phải thợ của nhà thì 409
  reassign: (workOrderId: string, assigneeId: string) =>
    apiClient.post<ApiResponse<WorkOrder>>(ENDPOINTS.WORK_ORDER_REASSIGN(workOrderId), { assignee_id: assigneeId }),
}
