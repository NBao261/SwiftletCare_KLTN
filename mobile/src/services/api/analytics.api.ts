import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type {
  AnalyticsRange,
  ApiResponse,
  AutonomyResult,
  BirdCountBucketsResult,
  BirdCountDailyResult,
  BirdCountToday,
  BirdCountTrendsResult,
  ControlPerformanceResult,
  ControlSuggestion,
  CorrelationResult,
  EnergyEstimate,
  EnvCompareResult,
  EnvSummaryResult,
  ForecastResult,
  RelayChange,
  RelayHourlyResult,
  SwitchingReviewResult,
} from '@/types'

// API phân tích (ANALYTICS-FR-*): đàn chim theo nhà, môi trường và điều khiển theo zone
export const analyticsApi = {
  // Số đếm từng ngày của cả nhà, ngày giờ Việt Nam (ANALYTICS-FR-002)
  getBirdCountDaily: (houseId: string, from: string, to: string) =>
    apiClient.get<ApiResponse<BirdCountDailyResult>>(ENDPOINTS.BIRD_COUNT_DAILY, { params: { houseId, from, to } }),

  // Quy mô đàn theo tuần, theo tháng của nhà trong số ngày gần nhất (ANALYTICS-FR-002)
  getBirdCountTrends: (houseId: string, days: number) =>
    apiClient.get<ApiResponse<BirdCountTrendsResult>>(ENDPOINTS.BIRD_COUNT_TRENDS, { params: { houseId, days } }),

  // Số đếm hôm nay của cả nhà yến (VISION-FR-012)
  getBirdCountCurrent: (houseId: string) =>
    apiClient.get<ApiResponse<BirdCountToday>>(ENDPOINTS.BIRD_COUNT_CURRENT, { params: { houseId } }),

  // Số đếm từng khung 5 phút (VISION-FR-017), tối đa 7 ngày
  getBirdCountBuckets: (houseId: string, from: string, to: string) =>
    apiClient.get<ApiResponse<BirdCountBucketsResult>>(ENDPOINTS.BIRD_COUNT_BUCKETS, { params: { houseId, from, to } }),

  // Môi trường theo ngày của zone ghép với tỉ lệ về tổ của nhà (ANALYTICS-FR-003)
  getCorrelation: (zoneId: string, days: number) =>
    apiClient.get<ApiResponse<CorrelationResult>>(ENDPOINTS.ENVIRONMENT_CORRELATION, { params: { zoneId, days } }),

  // Chuỗi trung bình 6 chỉ số của zone theo khoảng (ANALYTICS-FR-001)
  getEnvSummary: (zoneId: string, range: AnalyticsRange) =>
    apiClient.get<ApiResponse<EnvSummaryResult>>(ENDPOINTS.ENV_SUMMARY, { params: { zoneId, range } }),

  // Hiệu quả điều khiển của zone (ANALYTICS-FR-008)
  getControlPerformance: (zoneId: string, range: AnalyticsRange) =>
    apiClient.get<ApiResponse<ControlPerformanceResult>>(ENDPOINTS.CONTROL_PERFORMANCE, { params: { zoneId, range } }),

  // % thời gian tự động của zone (ANALYTICS-FR-011)
  getAutonomy: (zoneId: string, range: AnalyticsRange) =>
    apiClient.get<ApiResponse<AutonomyResult>>(ENDPOINTS.AUTONOMY, { params: { zoneId, range } }),

  // Dự báo nhiệt, ẩm 60 phút tới (ANALYTICS-FR-009)
  getForecast: (zoneId: string) => apiClient.get<ApiResponse<ForecastResult>>(ENDPOINTS.FORECAST, { params: { zoneId } }),

  // Gợi ý hệ số bộ điều khiển fuzzy (ANALYTICS-FR-010), chỉ đọc
  getControlSuggestion: (zoneId: string) =>
    apiClient.get<ApiResponse<ControlSuggestion>>(ENDPOINTS.CONTROL_SUGGESTION, { params: { zoneId } }),

  // Số đo trung bình của nhiều tầng trong cùng khoảng, kèm ngưỡng từng tầng để tô số ngoài ngưỡng
  getEnvCompare: (zoneIds: string[], range: AnalyticsRange) =>
    apiClient.get<ApiResponse<EnvCompareResult>>(ENDPOINTS.ENV_COMPARE, { params: { zoneIds: zoneIds.join(','), range } }),

  // Điện năng ước tính của bơm và quạt theo tháng, 90 ngày gần nhất của một nhà (BR-45)
  getEnergy: (houseId: string) => apiClient.get<ApiResponse<EnergyEstimate>>(ENDPOINTS.ENERGY, { params: { houseId } }),

  // Nhật ký relay của Zone, mới nhất trước, phân trang (ENV-FR-031); from/to là YYYY-MM-DD hoặc ngày giờ ISO, tối đa 7 ngày
  getRelayLog: (zoneId: string, from: string, to: string, page: number, limit: number) =>
    apiClient.get<ApiResponse<RelayChange[]>>(ENDPOINTS.RELAY_LOG, { params: { zoneId, from, to, page, limit } }),

  // Số lần đóng cắt mỗi giờ của từng relay so với hạn mức mỗi ngày (ANALYTICS-FR-018, BR-48)
  getRelayLogHourly: (zoneId: string, from: string, to: string) =>
    apiClient.get<ApiResponse<RelayHourlyResult>>(ENDPOINTS.RELAY_LOG_HOURLY, { params: { zoneId, from, to } }),

  // Rà soát đóng cắt một ngày giờ Việt Nam của Zone (ANALYTICS-FR-019)
  getSwitchingReview: (zoneId: string, date: string) =>
    apiClient.get<ApiResponse<SwitchingReviewResult>>(ENDPOINTS.SWITCHING_REVIEW, { params: { zoneId, date } }),
}
