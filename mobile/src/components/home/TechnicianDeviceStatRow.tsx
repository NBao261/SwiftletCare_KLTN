import { StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { WifiHighIcon } from 'phosphor-react-native'
import { StatRow, type StatTone } from '@/components/home/StatRow'
import { Card } from '@/components/ui/card'
import { Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { summarizeDeviceStatuses, type DeviceStatusSummary } from '@/utils/device.utils'
import { t } from '@/utils/i18n.utils'

// Icon xanh khi mọi thiết bị online, cam khi có thiết bị mất kết nối
function getDeviceTone(summary: DeviceStatusSummary | null): StatTone {
  if (!summary || summary.total === 0) return 'neutral'
  if (summary.offline > 0) return 'problem'
  return summary.pending > 0 ? 'neutral' : 'healthy'
}

/** Dòng thiết bị trên Trang chủ kỹ thuật viên (FARM-FR-005, G-36, 13/12/2026): số bộ điều khiển và camera đang online trên tổng của
 * các nhà được giao (backend chỉ trả thiết bị của các nhà đó), cam khi có thiết bị mất kết nối; chạm mở màn Thiết bị, màn tự mở tab
 * Cần xử lý khi có thiết bị cần xử lý. Bản riêng của kỹ thuật viên, không dùng chung với thẻ Tổng quan của chủ trại */
export function TechnicianDeviceStatRow() {
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const sensorNodes = sensorNodesQuery.data?.data
  const cameraNodes = cameraNodesQuery.data?.data
  const nodes = sensorNodes && cameraNodes ? [...sensorNodes, ...cameraNodes] : null
  const summary = nodes ? summarizeDeviceStatuses(nodes.map(node => node.status)) : null

  return (
    <Card style={styles.card}>
      <StatRow
        icon={WifiHighIcon}
        tone={getDeviceTone(summary)}
        label={t('Thiết bị online')}
        value={summary ? `${summary.online}/${summary.total}` : '_'}
        onPress={() => router.push('/devices')}
        isLoading={sensorNodesQuery.isLoading || cameraNodesQuery.isLoading}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { paddingVertical: Spacing.xs },
})
