import { useState } from 'react'
import { router } from 'expo-router'
import { WifiHighIcon } from 'phosphor-react-native'
import { StatDetailSheet } from '@/components/home/StatDetailSheet'
import { StatRow, type StatTone } from '@/components/home/StatRow'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { formatTimeAgo } from '@/utils/date.utils'
import { summarizeDeviceStatuses, withSimulatedLabel, type DeviceStatusSummary } from '@/utils/device.utils'
import type { DeviceTab } from '@/utils/deviceWork.utils'
import { getDeviceStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

// Câu tóm tắt: ưu tiên báo thiết bị mất kết nối, rồi tới thiết bị chưa gửi heartbeat đầu tiên
function getDeviceSummary(summary: DeviceStatusSummary): string {
  if (summary.total === 0) return t('Chưa có thiết bị')
  if (summary.offline > 0) return t('{count} mất kết nối', { count: summary.offline })
  if (summary.pending > 0) return t('{count} chờ kết nối', { count: summary.pending })
  return t('Tất cả đang online')
}

// Icon xanh khi mọi thiết bị online, cam khi có thiết bị mất kết nối
function getDeviceTone(summary: DeviceStatusSummary | null): StatTone {
  if (!summary || summary.total === 0) return 'neutral'
  if (summary.offline > 0) return 'problem'
  return summary.pending > 0 ? 'neutral' : 'healthy'
}

// Tab của màn Thiết bị mà "Xem tất cả" mở: có thiết bị mất kết nối thì Cần xử lý, chỉ có thiết bị chờ kết nối thì Chờ kết nối
function getDevicesTab(summary: DeviceStatusSummary | null): DeviceTab {
  if (summary && summary.offline > 0) return 'attention'
  return summary && summary.pending > 0 ? 'PENDING' : 'all'
}

// Dòng thiết bị của thẻ Tổng quan: số thiết bị (bộ điều khiển + camera) đang online trên tổng, cộng mọi Farm; bảng chi tiết kể
// thiết bị chưa online (mất kết nối kèm lúc nhận tín hiệu cuối), chạm một dòng mở thiết bị đó ở màn Thiết bị (G-36)
export function DeviceStatRow() {
  const [isSheetOpen, setSheetOpen] = useState(false)
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const sensorNodes = sensorNodesQuery.data?.data
  const cameraNodes = cameraNodesQuery.data?.data

  const nodes = sensorNodes && cameraNodes ? [...sensorNodes, ...cameraNodes] : null
  const summary = nodes ? summarizeDeviceStatuses(nodes.map(node => node.status)) : null
  // Phần chi tiết chỉ liệt kê thiết bị chưa online
  const notOnlineNodes = (nodes ?? []).filter(node => node.status !== 'ONLINE')

  return (
    <>
      <StatRow
        icon={WifiHighIcon}
        tone={getDeviceTone(summary)}
        label={t('Thiết bị online')}
        value={summary ? `${summary.online}/${summary.total}` : '_'}
        onPress={() => setSheetOpen(true)}
        isLoading={sensorNodesQuery.isLoading || cameraNodesQuery.isLoading}
      />
      <StatDetailSheet
        visible={isSheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t('Thiết bị online')}
        listTitle={t('Thiết bị chưa online')}
        value={summary ? `${summary.online}/${summary.total}` : '_'}
        summary={summary ? getDeviceSummary(summary) : '_'}
        items={notOnlineNodes.map(node => {
          const statusText =
            node.status === 'OFFLINE' && node.last_heartbeat
              ? `${getDeviceStatusLabel(node.status)} · ${formatTimeAgo(node.last_heartbeat)}`
              : getDeviceStatusLabel(node.status)
          return {
            key: node._id,
            title: node.device_id,
            description: withSimulatedLabel(statusText, node.simulated),
            isProblem: node.status === 'OFFLINE',
            onPress: () => router.push({ pathname: '/devices', params: { deviceId: node._id } }),
            accessibilityHint: t('Xem chi tiết thiết bị'),
          }
        })}
        hiddenCount={0}
        onViewAll={() => router.push({ pathname: '/devices', params: { tab: getDevicesTab(summary) } })}
      />
    </>
  )
}
