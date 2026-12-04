import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { StatRow } from '@/components/analytics/StatRow'
import { MaintenanceStateLabel } from '@/components/maintenance/MaintenanceStateLabel'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDateTime } from '@/utils/date.utils'
import type { MaintenancePlan } from '@/types'
import { formatMaintenanceInterval, getMaintenanceBasisLabel, getMaintenanceEquipmentLabel } from '@/utils/label.utils'
import { describePlanProgress, formatMaintenanceDate } from '@/utils/maintenance.utils'
import { t } from '@/utils/i18n.utils'

interface MaintenancePlanSheetProps {
  plan: MaintenancePlan
  houseName: string
  usage: { used: number } | null
  onClose: () => void
  // Nút ở đáy bảng: chủ trại sửa kế hoạch, chuyên gia góp ý; không truyền thì không có
  footerAction?: { label: string; onPress: () => void }
}

// Chi tiết một kế hoạch bảo trì (OPS-FR-005…008), như khung chi tiết của web: nhà, chu kỳ và cách tính hạn, trạng thái, tiến độ, hạn kế
// tiếp, lần bảo trì gần nhất, nguồn của chu kỳ, ghi chú; danh sách kiểm; phiếu phòng ngừa đang mở; lịch sử bảo trì (mỗi phiếu phòng ngừa
// được duyệt là một lần) và góp ý của chuyên gia, mới nhất trước
export function MaintenancePlanSheet({ plan, houseName, usage, onClose, footerAction }: MaintenancePlanSheetProps) {
  const palette = usePalette()
  const records = [...(plan.records ?? [])].sort((first, second) => Date.parse(second.at) - Date.parse(first.at))
  const comments = [...(plan.comments ?? [])].sort((first, second) => Date.parse(second.at) - Date.parse(first.at))
  const nextDue =
    plan.basis !== 'CALENDAR' ? t('Theo bộ đếm') : plan.next_due_at ? formatMaintenanceDate(plan.next_due_at) : '_'

  const openWorkOrder = (workOrderId: string) => {
    onClose()
    router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
  }

  return (
    <BottomSheet
      visible
      onClose={onClose}
      footer={footerAction ? <Button label={footerAction.label} variant="outline" size="md" onPress={footerAction.onPress} /> : undefined}
    >
      <View style={styles.header}>
        <Text variant="heading">{getMaintenanceEquipmentLabel(plan.equipment)}</Text>
        <MaintenanceStateLabel state={plan.state} />
      </View>
      <View>
        <StatRow label={t('Nhà yến')} value={houseName} />
        <StatRow
          label={t('Chu kỳ')}
          value={`${formatMaintenanceInterval(plan.basis, plan.interval)} · ${getMaintenanceBasisLabel(plan.basis)}`}
        />
        {plan.basis !== 'CALENDAR' && <StatRow label={t('Tiến độ')} value={describePlanProgress(plan, usage)} />}
        {plan.due_since && (
          <StatRow label={t('Đến hạn từ')} value={formatMaintenanceDate(plan.due_since)} isWarning={plan.state === 'OVERDUE'} />
        )}
        <StatRow label={t('Hạn kế tiếp')} value={nextDue} />
        <StatRow label={t('Bảo trì gần nhất')} value={plan.last_done_at ? formatDateTime(plan.last_done_at) : '_'} />
        <StatRow label={t('Nguồn của chu kỳ')} value={plan.source || '_'} />
        {plan.note ? <StatRow label={t('Ghi chú')} value={plan.note} /> : null}
      </View>

      <View style={styles.section}>
        <Text variant="body" weight="semiBold">
          {t('Danh sách kiểm')}
        </Text>
        {plan.checklist_template.map((item, index) => (
          <Text key={`${index}-${item}`} variant="small">
            {`${index + 1}. ${item}`}
          </Text>
        ))}
      </View>

      {(plan.open_work_orders?.length ?? 0) > 0 && (
        <View style={styles.section}>
          <Text variant="body" weight="semiBold">
            {t('Phiếu công việc phòng ngừa đang mở')}
          </Text>
          {plan.open_work_orders?.map((workOrderId, index) => (
            <Button
              key={workOrderId}
              variant="outline"
              size="sm"
              label={t('Mở phiếu công việc {n}', { n: index + 1 })}
              onPress={() => openWorkOrder(workOrderId)}
              style={styles.workOrderButton}
            />
          ))}
        </View>
      )}

      <View style={styles.section}>
        <Text variant="body" weight="semiBold">
          {t('Lịch sử bảo trì')}
        </Text>
        {records.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa có lần bảo trì nào được ghi.')}
          </Text>
        ) : (
          records.map((record, index) => (
            <View
              key={record.work_order_id}
              style={[styles.item, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
            >
              <Text variant="small" weight="semiBold">
                {`${record.kind === 'CALIBRATION' ? t('Hiệu chuẩn') : t('Bảo trì')} · ${formatDateTime(record.at)}`}
              </Text>
              {record.next_due_at ? (
                <Text variant="small" color={palette.textSecondary}>
                  {t('Hạn kế tiếp: {date}', { date: formatMaintenanceDate(record.next_due_at) })}
                </Text>
              ) : null}
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text variant="body" weight="semiBold">
          {t('Góp ý của chuyên gia')}
        </Text>
        {comments.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa có góp ý.')}
          </Text>
        ) : (
          comments.map((comment, index) => (
            <View
              key={`${comment.at}-${index}`}
              style={[styles.item, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
            >
              <Text variant="small">{comment.text}</Text>
              <Text variant="small" color={palette.textSecondary}>
                {formatDateTime(comment.at)}
              </Text>
            </View>
          ))
        )}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  section: { gap: Spacing.sm },
  workOrderButton: { alignSelf: 'flex-start' },
  item: { gap: Spacing.xs, paddingTop: Spacing.sm },
})
