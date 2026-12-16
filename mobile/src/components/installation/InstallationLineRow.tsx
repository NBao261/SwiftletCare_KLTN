import { StyleSheet, View } from 'react-native'
import { CameraIcon, CpuIcon } from 'phosphor-react-native'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { InstallationPlanLine } from '@/types'
import { getLineLabel, getProblemLabel, isLineWaitingForUser } from '@/utils/installationPlan.utils'
import { getWorkOrderStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

interface InstallationLineRowProps {
  line: InstallationPlanLine
  hasDivider: boolean
  canReport: boolean
  onReport: () => void
  // Có thì dòng có nút "Đã nhận" (nhận máy không cần quét nhãn); không truyền thì chỉ nhận bằng quét nhãn
  onReceive?: () => void
  onOpenWorkOrder: (workOrderId: string) => void
}

// Tên một dòng thiết bị: "Bộ điều khiển · Zone 1" hoặc "Camera đếm chim"
export function getLineTitle(line: InstallationPlanLine): string {
  if (line.kind === 'CAMERA') return t('Camera đếm chim')
  return line.zone_name ? `${t('Bộ điều khiển')} · ${line.zone_name}` : t('Bộ điều khiển')
}

// Một dòng thiết bị của kế hoạch lắp đặt (FARM-FR-021): loại, Zone, mã đã cấp, trạng thái (cam khi chờ người dùng làm tiếp), lần báo
// thiếu hay hỏng, điều kiện vận hành còn thiếu, phiếu lắp đặt; nút nhận máy (màn truyền onReceive) và báo
// thiếu hay hỏng khi máy đã cấp mà chưa đăng ký
export function InstallationLineRow({
  line,
  hasDivider,
  canReport,
  onReport,
  onReceive,
  onOpenWorkOrder,
}: InstallationLineRowProps) {
  const palette = usePalette()
  const KindIcon = line.kind === 'CAMERA' ? CameraIcon : CpuIcon
  const deviceCode = line.node?.device_id ?? line.device_id
  const workOrder = line.work_order

  return (
    <View style={[styles.row, hasDivider && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}>
      <View style={styles.header}>
        <KindIcon size={20} color={palette.text} />
        <View style={styles.flex}>
          <Text variant="body" weight="semiBold">
            {getLineTitle(line)}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {deviceCode ? t('Mã đã cấp: {code}', { code: deviceCode }) : t('Chưa cấp thiết bị')}
          </Text>
        </View>
        <Text
          variant="small"
          weight="semiBold"
          color={isLineWaitingForUser(line.state) ? palette.alert : palette.textSecondary}
          style={styles.state}
        >
          {getLineLabel(line)}
        </Text>
      </View>
      {line.problem && (
        <Text variant="small" color={palette.alert}>
          {[
            getProblemLabel(line.problem.kind),
            line.problem.device_id ? t('thiết bị cũ {device}', { device: line.problem.device_id }) : null,
            line.problem.note,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
      {workOrder && workOrder.missing.length > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Còn thiếu: {items}', { items: workOrder.missing.join(', ') })}
        </Text>
      )}
      {(workOrder || canReport || onReceive) && (
        <View style={styles.actions}>
          {onReceive && <Button label={t('Đã nhận')} size="sm" onPress={onReceive} />}
          {workOrder && (
            <Button
              label={t('Phiếu lắp đặt · {status}', { status: getWorkOrderStatusLabel(workOrder.status) })}
              variant="outline"
              size="sm"
              onPress={() => onOpenWorkOrder(workOrder._id)}
            />
          )}
          {canReport && <Button label={t('Báo thiếu hay hỏng')} variant="outline" size="sm" onPress={onReport} />}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.sm, paddingVertical: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  flex: { flex: 1 },
  state: { maxWidth: '40%', textAlign: 'right' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
})
