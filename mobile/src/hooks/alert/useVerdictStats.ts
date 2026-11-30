import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'

// Tỷ lệ cảnh báo suy luận được xác nhận theo loại ở một farm (EXPERT-FR-003), để chuyên gia chỉnh tham số phát hiện (EXPERT-FR-008)
export function useVerdictStats(farmId: string | undefined) {
  return useQuery({
    queryKey: ['alerts', 'verdict-stats', farmId],
    queryFn: () => alertApi.verdictStats(farmId ?? '').then(response => response.data.data),
    enabled: Boolean(farmId),
  })
}
