import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useDeviceOpenAlerts } from '@/hooks/alert/useDeviceOpenAlerts'
import { useLatestTelemetryOfZones } from '@/hooks/telemetry/useLatestTelemetryOfZones'
import { usePalette } from '@/hooks/theme/usePalette'
import type { SensorNode } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import { buildDeviceParts, type DevicePart, type DevicePartStatus, FAULT_PART_STATUSES } from '@/utils/deviceParts.utils'
import { t } from '@/utils/i18n.utils'
import { getMetricLabel, getMetricUnit, getRelayLabel } from '@/utils/label.utils'
import { formatDecimal } from '@/utils/number.utils'

// Chữ trạng thái của một bộ phận, cùng chữ với web
const PART_STATUS_LABELS: Record<DevicePartStatus, string> = {
  ok: 'Hoạt động',
  on: 'Đang bật',
  off: 'Đang tắt',
  fault: 'Lỗi',
  missing: 'Chưa thấy module loa',
  stale: 'Số đo đã cũ',
  noData: 'Chưa có số đo',
  offline: 'Mất kết nối',
  pending: 'Chờ kết nối',
}

// Tên bộ phận: cảm biến theo tên chỉ số, chấp hành theo tên relay
function getPartLabel(part: DevicePart): string {
  if (part.kind === 'speaker' || part.kind === 'misting' || part.kind === 'ventilation') return getRelayLabel(part.kind)
  return getMetricLabel(part.kind)
}

// Chữ bên phải: số đo kèm đơn vị (cảm biến) hoặc dòng đo (bơm, quạt) rồi trạng thái
function getPartValueText(part: DevicePart): string {
  const status = t(PART_STATUS_LABELS[part.status])
  if (part.value === undefined) return status
  if (part.kind === 'misting' || part.kind === 'ventilation') return `${formatDecimal(part.value, 1)} A · ${status}`
  if (part.kind === 'speaker') return status
  return `${formatDecimal(part.value, 1)}${getMetricUnit(part.kind)} · ${status}`
}

interface DevicePartsListProps {
  controller: SensorNode
}

// Bộ phận của một bộ điều khiển ở sheet thiết bị của chủ trại (10/12/2026), như bảng bộ phận của web: từng cảm biến, loa và relay
// với trạng thái tính từ số đo mới nhất của Zone và các cảnh báo thiết bị còn mở (`utils/deviceParts.utils`); lỗi tô cam
export function DevicePartsList({ controller }: DevicePartsListProps) {
  const palette = usePalette()
  const telemetry = useLatestTelemetryOfZones([controller.zone_id])
  const alertsQuery = useDeviceOpenAlerts(controller._id, true)
  const reading = telemetry.latestByZoneId.get(controller.zone_id)
  const parts = buildDeviceParts(controller, reading, alertsQuery.data?.data ?? [])
  const faultyCount = parts.filter(part => FAULT_PART_STATUSES.has(part.status)).length

  return (
    <View style={styles.block}>
      <Text variant="body" weight="semiBold">
        {t('Bộ phận của bộ điều khiển')}
      </Text>
      <Text variant="small" color={faultyCount > 0 ? palette.alert : palette.textSecondary}>
        {[
          faultyCount > 0 ? t('{count} bộ phận lỗi', { count: faultyCount }) : null,
          reading && reading.node_id === controller._id
            ? t('Số đo lúc {time}', { time: formatDateTime(reading.timestamp) })
            : t('Chưa có số đo'),
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <View>
        {parts.map((part, index) => {
          const label = getPartLabel(part)
          const value = getPartValueText(part)
          const isFault = FAULT_PART_STATUSES.has(part.status)
          return (
            <View
              key={part.kind}
              style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
              accessible
              accessibilityLabel={`${label}: ${value}`}
            >
              <Text variant="body" color={palette.textSecondary} style={styles.label}>
                {label}
              </Text>
              <Text variant="body" weight="semiBold" numberOfLines={1} color={isFault ? palette.alert : undefined}>
                {value}
              </Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
  label: { flex: 1 },
})
