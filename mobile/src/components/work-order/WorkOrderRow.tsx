import { Pressable, StyleSheet, View } from 'react-native'
import { DotsThreeIcon } from 'phosphor-react-native'
import { WorkOrderStatusLabel } from '@/components/work-order/WorkOrderStatusLabel'
import { Button } from '@/components/ui/button'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { WorkOrder } from '@/types'
import { formatDateTime, formatTimeAgo } from '@/utils/date.utils'
import { getAlertTypeLabel, getWorkOrderOriginLabel, getWorkOrderStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { getWorkOrderTitle, type WorkOrderAction } from '@/utils/workOrder.utils'

// Chữ trên nút việc chính, cùng web
const PRIMARY_LABELS: Partial<Record<WorkOrderAction, string>> = {
  start: 'Bắt đầu làm',
  done: 'Báo xong',
  approve: 'Duyệt và đóng',
}

interface WorkOrderRowProps {
  workOrder: WorkOrder
  // Tên nhà của Work Order (tra từ danh sách nhà); không tìm thấy thì "_"
  houseName: string
  hasDivider: boolean
  onPress: () => void
  // Việc chính hiện thành nút (bắt đầu, báo xong, duyệt); không có thì dòng không có nút
  primaryAction?: WorkOrderAction | null
  onPrimaryAction?: () => void
  isPrimaryPending?: boolean
  // Còn thao tác phụ (mở lại, giao lại, huỷ) thì hiện nút ⋯
  onOpenMenu?: () => void
}

// Một phiếu trong danh sách, như dòng bảng của web: việc cần làm và loại sự cố (hoặc nguồn mở), trạng thái; nhà và người làm (chưa
// giao thì ghi rõ); cách đây bao lâu và giờ mở; rồi nút việc chính và nút ⋯. Bấm dòng mở chi tiết
export function WorkOrderRow({
  workOrder,
  houseName,
  hasDivider,
  onPress,
  primaryAction,
  onPrimaryAction,
  isPrimaryPending = false,
  onOpenMenu,
}: WorkOrderRowProps) {
  const palette = usePalette()
  const title = getWorkOrderTitle(workOrder)
  const source = workOrder.alert_type ? getAlertTypeLabel(workOrder.alert_type) : getWorkOrderOriginLabel(workOrder.origin)
  const assigneeName = workOrder.assignee?.full_name ?? null
  const primaryLabel = primaryAction ? PRIMARY_LABELS[primaryAction] : undefined
  const hasActions = Boolean(primaryLabel && onPrimaryAction) || Boolean(onOpenMenu)

  return (
    <Pressable
      onPress={onPress}
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        getWorkOrderStatusLabel(workOrder.status),
        source,
        houseName,
        assigneeName ?? t('Chưa giao'),
        formatDateTime(workOrder.opened_at),
      ].join(', ')}
      accessibilityHint={t('Xem chi tiết phiếu công việc')}
    >
      <View style={styles.header}>
        <View style={styles.texts}>
          <Text variant="body" weight="semiBold" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
            {source}
          </Text>
        </View>
        <WorkOrderStatusLabel status={workOrder.status} />
      </View>
      <Text variant="small" numberOfLines={1}>
        {houseName}
        <Text variant="small" color={palette.textSecondary}>
          {' · '}
          {assigneeName ?? t('Chưa giao')}
        </Text>
      </Text>
      <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
        {`${formatTimeAgo(workOrder.opened_at)} · ${formatDateTime(workOrder.opened_at)}`}
      </Text>
      {hasActions && (
        <View style={styles.actions}>
          {primaryLabel && onPrimaryAction && (
            <Button
              label={t(primaryLabel)}
              size="sm"
              onPress={onPrimaryAction}
              loading={isPrimaryPending}
              style={styles.primary}
            />
          )}
          {onOpenMenu && <IconButton icon={DotsThreeIcon} label={t('Thao tác khác')} onPress={onOpenMenu} />}
        </View>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.xs, paddingVertical: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingTop: Spacing.sm },
  primary: { flex: 1 },
})
