import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import { toVerdictQueryParams } from '@/utils/alertList.utils'

// Đủ để tìm mức cao nhất cho màu dòng tóm tắt; số đếm lấy từ meta.total nên không bị giới hạn này
const FETCH_LIMIT = 50

// Cảnh báo chờ kiểm chứng của một nhà — đúng danh sách tab "Chờ kiểm chứng" của menu Cảnh báo lọc nhà này (cùng tham số
// toVerdictQueryParams), để số ở màn nhà bằng số bên menu (user, 03/12/2026) và cộng với việc chờ khác ra đúng số trên tab "Cảnh báo &
// việc chờ". Khoá không phải 'list' để invalidateAlertQueries tải lại ngay sau mỗi kết luận
export function useHousePendingVerdicts(houseId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['alerts', 'house-pending', houseId],
    queryFn: () =>
      alertApi
        .list(toVerdictQueryParams({ farmId: null, houseId, zoneId: null, type: null, level: null }, 'pending', 1, FETCH_LIMIT))
        .then(response => ({ alerts: response.data.data, total: response.data.meta?.total ?? response.data.data.length })),
    enabled: enabled && Boolean(houseId),
  })
}
