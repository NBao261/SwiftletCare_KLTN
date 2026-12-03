import { useQuery } from '@tanstack/react-query'
import { recommendationRuleApi } from '@/services/api/recommendationRule.api'

// Hiệu quả theo luật của farm (EXPERT-FR-019): một dòng mỗi luật
export function useRecommendationRuleEffects(farmId: string) {
  return useQuery({
    queryKey: ['recommendation-rules', 'effects', farmId],
    queryFn: () => recommendationRuleApi.listEffects(farmId).then(response => response.data.data),
    enabled: Boolean(farmId),
  })
}
