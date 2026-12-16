import { useIsFocused } from 'expo-router'
import { useQueries } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import { groupDeviceAlertsByNode } from '@/utils/deviceWork.utils'

// Một nhà hiếm khi quá ngần này cảnh báo mở; như web (useDeviceOpenItems) chỉ tải một trang mỗi nhà
const OPEN_ALERTS_LIMIT = 100
// Không có sự kiện socket khi cảnh báo tự đóng nên tải lại định kỳ, chỉ khi màn đang hiện
const REFRESH_INTERVAL_MS = 30 * 1000

// Cảnh báo thiết bị đang mở của các nhà, gom theo thiết bị (FARM-FR-015): mỗi nhà một lần GET /alerts?houseId&open=true rồi gom
// theo node_id ở máy, như web, không gọi theo từng thiết bị. Khoá khác khoá cảnh báo của một thiết bị (['alerts', 'device-open', …])
export function useOpenDeviceAlertsOfHouses(houseIds: string[], enabled: boolean) {
  const isFocused = useIsFocused()
  return useQueries({
    queries: houseIds.map(houseId => ({
      queryKey: ['alerts', 'house-device-open', houseId],
      queryFn: () =>
        alertApi.list({ houseId, open: 'true', limit: String(OPEN_ALERTS_LIMIT) }).then(response => response.data.data),
      enabled,
      refetchInterval: isFocused ? REFRESH_INTERVAL_MS : false,
    })),
    combine: results => ({
      alertsByNode: groupDeviceAlertsByNode(results.flatMap(result => result.data ?? [])),
      isLoading: results.some(result => result.isLoading),
      isError: results.some(result => result.isError),
      refetch: () => Promise.all(results.map(result => result.refetch())),
    }),
  })
}
