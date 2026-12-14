import { useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchDeviceOpenAlerts, getDeviceOpenAlertsKey } from '@/hooks/alert/useDeviceOpenAlerts'
import { deviceApi } from '@/services/api/device.api'
import { telemetryApi } from '@/services/api/telemetry.api'
import type { SensorNode } from '@/types'

// Nút "Kiểm tra lại" của bảng bộ phận, như web: tải lại bộ điều khiển, số đo mới nhất của Zone và cảnh báo còn mở của thiết bị (API
// không có lệnh bắt thiết bị đo lại). Đủ cả ba mới ghi vào cache: lỗi thì số đang hiện giữ nguyên, màn không chuyển sang báo lỗi
export function useRecheckDeviceParts({ _id: nodeId, zone_id: zoneId }: Pick<SensorNode, '_id' | 'zone_id'>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      const [controllers, reading, openAlerts] = await Promise.all([
        deviceApi.listSensorNodes().then(response => response.data),
        telemetryApi.getLatest(zoneId).then(response => response.data),
        fetchDeviceOpenAlerts(nodeId),
      ])
      return { controllers, reading, openAlerts, checkedAt: new Date().toISOString() }
    },
    onSuccess: ({ controllers, reading, openAlerts }) => {
      queryClient.setQueryData(['devices', 'sensor-nodes'], controllers)
      queryClient.setQueryData(['telemetry', 'latest', zoneId], reading)
      queryClient.setQueryData(getDeviceOpenAlertsKey(nodeId), openAlerts)
    },
  })
}
