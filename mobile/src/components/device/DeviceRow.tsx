import { Pressable, StyleSheet, View } from 'react-native'
import { CaretRightIcon, CpuIcon, VideoCameraIcon } from 'phosphor-react-native'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { DeviceStatus } from '@/types'
import { formatElapsed } from '@/utils/date.utils'
import { getDeviceWork, type DeviceListItem } from '@/utils/deviceWork.utils'
import { getDeviceStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

const DOT_SIZE = 8

interface DeviceRowProps {
  item: DeviceListItem
  now: number
  hasDivider: boolean
  onPress: () => void
}

// Một thiết bị ở màn Thiết bị (FARM-FR-005, 015), như hàng của bảng thiết bị web: mã, nhà · tầng (camera ghi cả nhà), tín hiệu gần
// nhất, trạng thái kết nối, câu việc cần làm (cam khi cần người xử lý) và số cảnh báo thiết bị đang mở; chạm mở chi tiết
export function DeviceRow({ item, now, hasDivider, onPress }: DeviceRowProps) {
  const palette = usePalette()
  const { entry } = item
  const { device } = entry
  const work = getDeviceWork(entry, now)
  const isOffline = device.status === 'OFFLINE'
  const statusLabel = getDeviceStatusLabel(device.status)
  const DeviceIcon = entry.kind === 'controller' ? CpuIcon : VideoCameraIcon
  const kindLabel = entry.kind === 'controller' ? t('Bộ điều khiển') : t('Camera AI')
  const place = `${item.houseName} · ${item.zoneName ?? t('Cả nhà')}`
  const lastSeen = device.last_heartbeat
    ? t('tín hiệu {elapsed} trước', { elapsed: formatElapsed(now - new Date(device.last_heartbeat).getTime()) })
    : t('chưa có tín hiệu')
  const alertText = item.openAlertCount > 0 ? t('{count} cảnh báo đang mở', { count: item.openAlertCount }) : null
  const statusDotColor: Record<DeviceStatus, string> = {
    ONLINE: palette.deviceOnline,
    OFFLINE: palette.deviceOffline,
    PENDING: palette.devicePending,
  }

  return (
    <Pressable
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[device.device_id, kindLabel, place, statusLabel, lastSeen, work?.text, alertText]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint={t('Xem chi tiết thiết bị')}
    >
      <DeviceIcon size={20} color={isOffline ? palette.alert : palette.textSecondary} />
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <Text variant="body" weight="semiBold" numberOfLines={1} style={styles.title}>
            {device.device_id}
          </Text>
          <SimulatedBadge simulated={device.simulated} />
        </View>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {`${place} · ${lastSeen}`}
        </Text>
        {work && (
          <Text variant="small" color={work.tone === 'warn' ? palette.alert : palette.textSecondary} numberOfLines={3}>
            {work.text}
          </Text>
        )}
        {alertText && (
          <Text variant="small" weight="semiBold" color={palette.alert}>
            {alertText}
          </Text>
        )}
      </View>
      <View style={styles.status}>
        <View style={[styles.dot, { backgroundColor: statusDotColor[device.status] }]} />
        <Text variant="small">{statusLabel}</Text>
      </View>
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 44, paddingVertical: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  title: { flexShrink: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
