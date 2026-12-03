import { useIsFocused } from 'expo-router'
import { useQueries } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'

// Không có sự kiện socket khi cảnh báo tự đóng nên tải lại định kỳ, chỉ khi màn đang hiện
const REFRESH_INTERVAL_MS = 30 * 1000

// Số cảnh báo còn hiệu lực (ACTIVE, ACKNOWLEDGED) của từng nhà: GET /alerts?houseId đã gồm cảnh báo các tầng của nhà
// (ALERT-FR-007), mỗi nhà chỉ tải 1 dòng và đọc meta.total. Khoá bắt đầu bằng 'alerts' nên tải lại cùng danh sách cảnh báo
export function useOpenAlertCountsOfHouses(houseIds: string[]) {
  const isFocused = useIsFocused()
  return useQueries({
    queries: houseIds.map(houseId => ({
      queryKey: ['alerts', 'open-count-of-house', houseId],
      queryFn: () =>
        alertApi
          .list({ houseId, open: 'true', limit: '1' })
          .then(response => response.data.meta?.total ?? response.data.data.length),
      refetchInterval: isFocused ? REFRESH_INTERVAL_MS : false,
    })),
    combine: results => ({
      countByHouse: new Map(
        results.flatMap((result, index) => (result.data === undefined ? [] : [[houseIds[index], result.data] as const])),
      ),
      isLoading: results.some(result => result.isLoading),
      isError: results.some(result => result.isError),
    }),
  })
}
