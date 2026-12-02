import { apiClient } from '@/services/api/apiClient'
import { ENDPOINTS } from '@/constants/apiEndpoints'
import type { ApiResponse, RecommendationRule, RecommendationRuleEffect, RecommendationRuleInput } from '@/types'

// API luật khuyến nghị (EXPERT-FR-016, 019)
export const recommendationRuleApi = {
  // Luật của farm, mới sửa trước, theo trang (meta)
  list: (farmId: string, page: number, limit: number) =>
    apiClient.get<ApiResponse<RecommendationRule[]>>(ENDPOINTS.RECOMMENDATION_RULES, { params: { farmId, page, limit } }),
  // Hiệu quả theo luật: số khuyến nghị đã mở, chấp nhận, đo, cải thiện
  listEffects: (farmId: string) =>
    apiClient.get<ApiResponse<RecommendationRuleEffect[]>>(ENDPOINTS.RECOMMENDATION_RULE_EFFECTS, { params: { farmId } }),
  create: (farmId: string, input: RecommendationRuleInput) =>
    apiClient.post<ApiResponse<RecommendationRule>>(ENDPOINTS.RECOMMENDATION_RULES, { farm_id: farmId, ...input }),
  // Thay nội dung luật; active bỏ trống thì giữ trạng thái hiện tại
  update: (ruleId: string, input: RecommendationRuleInput) =>
    apiClient.put<ApiResponse<RecommendationRule>>(ENDPOINTS.RECOMMENDATION_RULE_DETAIL(ruleId), input),
}
