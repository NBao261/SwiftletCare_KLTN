import { useQueries } from '@tanstack/react-query'
import { recommendationRuleApi } from '@/services/api/recommendationRule.api'

// Trang lớn nhất backend trả (maxLimit của phân trang)
const PAGE_SIZE = 100

// Farm chứa một luật khuyến nghị, cho người thuộc nhiều farm mở luật từ thông báo hoặc việc chờ chỉ có ruleId (backend không có GET một
// luật): mỗi farm đọc trang đầu danh sách luật (mới sửa trước, nên luật vừa đề xuất nằm ở đó); không tìm thấy thì undefined
export function useRuleFarmId(ruleId: string | undefined, farmIds: string[], enabled: boolean): string | undefined {
  const queries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['recommendation-rules', 'find', farmId],
      queryFn: () => recommendationRuleApi.list(farmId, 1, PAGE_SIZE).then(response => response.data.data),
      enabled: enabled && Boolean(ruleId),
    })),
  })
  if (!ruleId) return undefined
  const index = queries.findIndex(query => query.data?.some(rule => rule._id === ruleId))
  return index >= 0 ? farmIds[index] : undefined
}
