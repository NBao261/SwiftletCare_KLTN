import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'

// Cảnh báo còn hiệu lực của một thiết bị (GET /alerts?nodeId&open=true, FARM-FR-015), như mục việc còn mở ở sheet thiết bị của web;
// một thiết bị hiếm khi quá vài cảnh báo mở nên tải một trang, màn ghi tổng số theo meta
const OPEN_ALERTS_LIMIT = 20

export const getDeviceOpenAlertsKey = (nodeId: string) => ['alerts', 'device-open', nodeId]

export const fetchDeviceOpenAlerts = (nodeId: string) =>
  alertApi.list({ nodeId, open: 'true', limit: String(OPEN_ALERTS_LIMIT) }).then(response => response.data)

export function useDeviceOpenAlerts(nodeId: string, enabled: boolean) {
  return useQuery({
    queryKey: getDeviceOpenAlertsKey(nodeId),
    queryFn: () => fetchDeviceOpenAlerts(nodeId),
    enabled: enabled && nodeId !== '',
  })
}
