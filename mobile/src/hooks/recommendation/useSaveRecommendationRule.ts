import { useMutation, useQueryClient } from '@tanstack/react-query'
import { recommendationRuleApi } from '@/services/api/recommendationRule.api'
import type { RecommendationRuleInput } from '@/types'

interface SaveRecommendationRuleInput {
  farmId: string
  // Có thì sửa (hoặc bật / tắt) luật đó, không thì viết luật mới
  ruleId?: string
  input: RecommendationRuleInput
}

// Viết, sửa, bật hoặc tắt luật khuyến nghị; xong thì tải lại luật, hiệu quả và việc chờ chuyên gia (luật chờ bật)
export function useSaveRecommendationRule() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ farmId, ruleId, input }: SaveRecommendationRuleInput) =>
      (ruleId ? recommendationRuleApi.update(ruleId, input) : recommendationRuleApi.create(farmId, input)).then(
        response => response.data.data,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['recommendation-rules'] })
      void queryClient.invalidateQueries({ queryKey: ['expert-activity'] })
    },
  })
}
