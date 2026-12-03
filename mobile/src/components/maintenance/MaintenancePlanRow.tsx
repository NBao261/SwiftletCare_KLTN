import { Pressable, StyleSheet, View } from 'react-native'
import { CaretRightIcon, DotsThreeIcon } from 'phosphor-react-native'
import { MaintenanceStateLabel } from '@/components/maintenance/MaintenanceStateLabel'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { MaintenancePlan } from '@/types'
import {
  formatMaintenanceInterval,
  getMaintenanceBasisLabel,
  getMaintenanceEquipmentLabel,
  getMaintenancePlanStateLabel,
} from '@/utils/label.utils'
import { describePlanProgress, formatMaintenanceDate } from '@/utils/maintenance.utils'
import { t } from '@/utils/i18n.utils'

interface MaintenancePlanRowProps {
  plan: MaintenancePlan
  houseName: string
  // Mức đã dùng từ bộ đếm của controller trong nhà (getPlanUsage); null khi theo lịch hoặc chưa có số
  usage: { used: number } | null
  hasDivider: boolean
  onPress: () => void
  // Có thao tác (sửa, xoá, góp ý) thì hiện nút ⋯
  onOpenMenu?: () => void
}

// Hạn của kế hoạch, như cột Hạn của web: đang đến hạn thì từ lúc nào; bơm, quạt theo bộ đếm (kèm mức đã dùng khi có số); theo lịch
// thì ngày kế tiếp
function describeDue(plan: MaintenancePlan, usage: { used: number } | null): string {
  const isDue = (plan.state === 'DUE' || plan.state === 'OVERDUE') && Boolean(plan.due_since)
  if (isDue && plan.due_since) return t('Đến hạn từ {date}', { date: formatMaintenanceDate(plan.due_since) })
  if (plan.basis !== 'CALENDAR') return usage ? describePlanProgress(plan, usage) : t('Theo bộ đếm')
  return plan.next_due_at ? t('Hạn {date}', { date: formatMaintenanceDate(plan.next_due_at) }) : '_'
}

// Một kế hoạch bảo trì, như dòng bảng của web: việc bảo trì và cách tính hạn, trạng thái; nhà và chu kỳ; hạn, rồi số phiếu đang mở
// (khi đến hạn) hoặc lần bảo trì trước. Bấm dòng xem chi tiết, nút ⋯ mở sửa, xoá (chủ trại) hoặc góp ý (chuyên gia)
export function MaintenancePlanRow({ plan, houseName, usage, hasDivider, onPress, onOpenMenu }: MaintenancePlanRowProps) {
  const palette = usePalette()
  const equipment = getMaintenanceEquipmentLabel(plan.equipment)
  const dueText = describeDue(plan, usage)
  const openCount = plan.open_work_orders?.length ?? 0
  const isDue = plan.state === 'DUE' || plan.state === 'OVERDUE'
  const note =
    isDue && openCount > 0
      ? t('{n} phiếu đang mở', { n: openCount })
      : plan.last_done_at
        ? t('Lần trước {date}', { date: formatMaintenanceDate(plan.last_done_at) })
        : null
  const placeText = `${houseName} · ${formatMaintenanceInterval(plan.basis, plan.interval)}`

  return (
    <Pressable
      onPress={onPress}
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityLabel={[equipment, getMaintenancePlanStateLabel(plan.state), placeText, dueText, note].filter(Boolean).join(', ')}
      accessibilityHint={t('Xem chi tiết kế hoạch bảo trì')}
    >
      <View style={styles.texts}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text variant="body" weight="semiBold" numberOfLines={1}>
              {equipment}
            </Text>
            <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
              {getMaintenanceBasisLabel(plan.basis)}
            </Text>
          </View>
          <MaintenanceStateLabel state={plan.state} />
        </View>
        <Text variant="small" numberOfLines={1}>
          {placeText}
        </Text>
        <Text variant="small" weight="semiBold" color={plan.state === 'OVERDUE' ? palette.alert : palette.text} numberOfLines={1}>
          {dueText}
          {note ? (
            <Text variant="small" color={palette.textSecondary}>
              {` · ${note}`}
            </Text>
          ) : null}
        </Text>
      </View>
      {onOpenMenu ? (
        <IconButton icon={DotsThreeIcon} label={t('Thao tác khác')} onPress={onOpenMenu} />
      ) : (
        <CaretRightIcon size={16} color={palette.textSecondary} />
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  flex: { flex: 1, minWidth: 0 },
})
