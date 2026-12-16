import { useQuery } from '@tanstack/react-query'
import { harvestApi } from '@/services/api/harvest.api'

// Đợt thu hoạch của một Farm. Mỗi lần mở màn tải lại: lần thu kỹ thuật viên vừa ghi (DRAFT) không có thông báo, nên dữ liệu ô
// "Lần thu chờ xác nhận" ở Trang chủ tải trước đó (cùng key, còn mới trong 5 phút) sẽ thiếu lần thu đang chờ chủ trại xác nhận
export function useFarmHarvests(farmId: string) {
  return useQuery({
    queryKey: ['harvests', farmId],
    queryFn: () => harvestApi.list({ farmId }).then(response => response.data),
    enabled: Boolean(farmId),
    refetchOnMount: 'always',
  })
}
