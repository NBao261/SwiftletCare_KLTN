import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'

// Tỷ lệ cảnh báo suy luận được xác nhận theo loại ở một farm, hoặc một Zone khi có zoneId (EXPERT-FR-003), để chuyên gia chỉnh tham
// số phát hiện (EXPERT-FR-008). isAllFarms: không có farm, Zone thì tính trên mọi farm (trang kiểm chứng đang xem "Tất cả trang trại")
export function useVerdictStats(farmId: string | null | undefined, zoneId?: string, isAllFarms = false) {
  return useQuery({
    queryKey: ['alerts', 'verdict-stats', farmId ?? null, zoneId, isAllFarms],
    queryFn: () => alertApi.verdictStats(farmId ?? null, zoneId).then(response => response.data.data),
    enabled: Boolean(farmId || zoneId || isAllFarms),
  })
}
