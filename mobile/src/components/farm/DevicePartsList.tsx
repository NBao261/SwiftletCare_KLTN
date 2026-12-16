import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useDeviceOpenAlerts } from '@/hooks/alert/useDeviceOpenAlerts'
import { useRecheckDeviceParts } from '@/hooks/device/useRecheckDeviceParts'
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
// với trạng thái tính từ số đo mới nhất của Zone và các cảnh báo thiết bị còn mở (`utils/deviceParts.utils`); lỗi tô cam.
// Số tự cập nhật theo socket; nút "Kiểm tra lại" tải lại ngay và ghi giờ kiểm tra
export function DevicePartsList({ controller }: DevicePartsListProps) {
  const palette = usePalette()
  const telemetry = useLatestTelemetryOfZones([controller.zone_id])
  const alertsQuery = useDeviceOpenAlerts(controller._id, true)
  const recheck = useRecheckDeviceParts(controller)
  const reading = telemetry.latestByZoneId.get(controller.zone_id)
  const parts = buildDeviceParts(controller, reading, alertsQuery.data?.data ?? [])
  const faultyCount = parts.filter(part => FAULT_PART_STATUSES.has(part.status)).length

  return (
    <View style={[styles.block, { borderTopColor: palette.divider }]}>
      <View style={styles.header}>
        <Text variant="body" weight="semiBold" style={styles.label}>
          {t('Bộ phận của bộ điều khiển')}
        </Text>
        <Button
          label={t('Kiểm tra lại')}
          variant="outline"
          size="sm"
          onPress={() => recheck.mutate()}
          loading={recheck.isPending}
          style={styles.recheckButton}
        />
      </View>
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
      {recheck.data && (
        <Text variant="small" color={palette.textSecondary} accessibilityLiveRegion="polite">
          {t('Kiểm tra lúc {time}', { time: formatDateTime(recheck.data.checkedAt) })}
        </Text>
      )}
      <FormMessage message={recheck.isError ? t('Không kiểm tra được thiết bị, thử lại sau.') : null} />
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
  // Đường kẻ ngăn các nút khởi động lại, cài lại Wi-Fi phía trên, cùng kiểu với DeviceOpenWork
  block: { gap: Spacing.sm, paddingTop: Spacing.lg, borderTopWidth: BorderWidth.hairline * 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  // Đang tải thì chữ đổi thành vòng quay: giữ bề rộng để nút không co lại
  recheckButton: { minWidth: 128 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
  label: { flex: 1 },
})
