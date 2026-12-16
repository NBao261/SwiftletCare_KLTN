import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type {
  HealthDisagreementsResponse,
  HealthEvaluation,
  ApiResponse,
  HealthRatingValue,
  HouseHealthDay,
  HouseHealthReport,
  HouseHealthReportKind,
  HouseHealthReportSummary,
  MyRatingState,
} from '@/types'

// Phạm vi của ngày lệch và độ khớp: một nhà hoặc mọi nhà của một farm
export type HealthScope = { houseId: string } | { farmId: string }
// Phạm vi các ngày: một nhà hoặc mọi nhà của một farm; ngày YYYY-MM-DD giờ Việt Nam, tối đa 31 ngày
export interface HealthDaysParams {
  houseId?: string
  farmId?: string
  from?: string
  to?: string
  myRatingState?: MyRatingState
}
// Một nhà hoặc mọi nhà của farm; không có kind = mọi loại; hasConclusion lọc theo kết luận của chuyên gia
export interface HouseReportsParams {
  houseId?: string
  farmId?: string
  kind?: HouseHealthReportKind
  hasConclusion?: boolean
  // 'YYYY-MM-DD' giờ VN: báo cáo có kỳ kết thúc từ from, kỳ bắt đầu tới to (api-spec GET /health-reports)
  from?: string
  to?: string
  page: number
  limit: number
}
// API trạng thái ngày và báo cáo sức khỏe theo nhà (ANALYTICS-FR-012, EXPERT-FR-005/006/012)
export const healthReportApi = {
  // Các ngày của nhà, mới nhất trước; có đủ trạng thái kể cả ngày người gọi chưa chấm (BR-31)
  listDays: (params: HealthDaysParams) => apiClient.get<ApiResponse<HouseHealthDay[]>>(ENDPOINTS.HEALTH_DAYS, { params }),

  getDay: (dayId: string) => apiClient.get<ApiResponse<HouseHealthDay>>(ENDPOINTS.HEALTH_DAY_DETAIL(dayId)),

  // Lưu mức và ảnh chụp trạng thái trong một lần ghi, trả ngày đầy đủ
  rateDay: (dayId: string, rating: HealthRatingValue, note?: string) =>
    apiClient.post<ApiResponse<HouseHealthDay>>(ENDPOINTS.HEALTH_DAY_RATING(dayId), { rating, note }),

  // Bỏ qua ngày không ra nhà yến, trả ngày đầy đủ
  skipDay: (dayId: string) => apiClient.post<ApiResponse<HouseHealthDay>>(ENDPOINTS.HEALTH_DAY_SKIP(dayId)),

  // Thay ghi chú của điểm đã chấm; mức không đổi
  updateRatingNote: (dayId: string, note: string) =>
    apiClient.patch<ApiResponse<HouseHealthDay>>(ENDPOINTS.HEALTH_DAY_RATING_NOTE(dayId), { note }),

  // Báo cáo của một nhà, mới nhất trước — danh sách chỉ có phần tóm tắt
  listHouseReports: ({ houseId, farmId, kind, hasConclusion, from, to, page, limit }: HouseReportsParams) =>
    apiClient.get<ApiResponse<HouseHealthReportSummary[]>>(ENDPOINTS.HEALTH_REPORTS, {
      params: { houseId, farmId: houseId ? undefined : farmId, kind, hasConclusion, from, to, page, limit },
    }),

  // CSV chỉ số theo ngày của một nhà hoặc mọi nhà của farm trong from…to, chữ theo ngôn ngữ đang chọn
  getDaysCsv: (scope: HealthScope, from: string, to: string, lang: 'vi' | 'en') =>
    apiClient.get<string>(ENDPOINTS.HEALTH_DAYS_CSV, { params: { ...scope, from, to, lang }, responseType: 'text' }),

  // Báo cáo chưa có kết luận của mọi nhà trong farm, mới nhất trước (việc chờ chuyên gia; meta.total = số báo cáo chờ kết luận)
  listFarmPendingReports: (farmId: string, page: number, limit: number) =>
    apiClient.get<ApiResponse<HouseHealthReportSummary[]>>(ENDPOINTS.HEALTH_REPORTS, {
      params: { farmId, hasConclusion: false, page, limit },
    }),

  getHouseReport: (reportId: string) => apiClient.get<ApiResponse<HouseHealthReport>>(ENDPOINTS.HEALTH_REPORT_DETAIL(reportId)),

  // Báo cáo theo yêu cầu của 1 nhà, tối đa 31 ngày; cùng khoảng thì backend tính lại bản cũ
  createCustomReport: (houseId: string, from: string, to: string) =>
    apiClient.post<ApiResponse<HouseHealthReport>>(ENDPOINTS.HEALTH_REPORTS, { houseId, from, to }),

  // Kết luận của chuyên gia (EXPERT-FR-006); chỉ người viết đầu tiên sửa được
  updateConclusion: (reportId: string, text: string) =>
    apiClient.put<ApiResponse<HouseHealthReport>>(ENDPOINTS.HEALTH_REPORT_CONCLUSION(reportId), { text }),

  // Ngày có lượt chấm lệch với trạng thái hệ thống lúc chấm của một nhà (EXPERT-FR-022); from…to là YYYY-MM-DD giờ VN
  listDisagreements: (houseId: string, from: string, to: string) =>
    apiClient.get<ApiResponse<HealthDisagreementsResponse>>(ENDPOINTS.HEALTH_DISAGREEMENTS, { params: { houseId, from, to } }),

  // Ngày lệch của mọi nhà trong farm
  listFarmDisagreements: (farmId: string, from: string, to: string) =>
    apiClient.get<ApiResponse<HealthDisagreementsResponse>>(ENDPOINTS.HEALTH_DISAGREEMENTS, { params: { farmId, from, to } }),

  // Độ khớp giữa hệ thống và người chấm của một nhà hoặc cả farm (ANALYTICS-FR-014)
  getEvaluation: (scope: HealthScope, from: string, to: string) =>
    apiClient.get<ApiResponse<HealthEvaluation>>(ENDPOINTS.HEALTH_EVALUATION, { params: { ...scope, from, to } }),
}
