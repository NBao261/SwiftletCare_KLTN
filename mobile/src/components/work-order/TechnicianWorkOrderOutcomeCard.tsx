import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { WorkOrder } from '@/types'
import { t } from '@/utils/i18n.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import { getFalseAlertGroup, getOutcomeLabel, getProposalParameterLabel } from '@/utils/visitOutcome.utils'

interface TechnicianWorkOrderOutcomeCardProps {
  workOrder: WorkOrder
}

// Kết cục kỹ thuật viên đã báo (OPS-FR-010), khối riêng của màn kỹ thuật viên: báo động giả — số đo tại chỗ và giá trị đã đề xuất
// (chuyên gia, hoặc chủ trại khi farm không có chuyên gia, quyết sau); thiết bị hỏng — bộ phận, đã thay tại chỗ chưa; chưa xử lý được —
// những gì đã thử. Phiếu chưa có kết cục thì không hiện
export function TechnicianWorkOrderOutcomeCard({ workOrder }: TechnicianWorkOrderOutcomeCardProps) {
  const palette = usePalette()
  const { outcome } = workOrder
  if (!outcome) return null
  const group = getFalseAlertGroup(workOrder.alert_type)

  return (
    <Card style={styles.card}>
      <StatRow label={t('Kết cục')} value={getOutcomeLabel(outcome)} />
      {outcome === 'FALSE_ALERT' && workOrder.false_alert && (
        <>
          <StatRow label={t('Số đo tại chỗ')} value={formatStoredNumber(workOrder.false_alert.measured_value)} />
          <View style={styles.block}>
            <Text variant="small" color={palette.textSecondary}>
              {t('Đề xuất sửa tham số')}
            </Text>
            {Object.entries(workOrder.false_alert.proposed).map(([key, value]) => {
              const { label, unit } = group ? getProposalParameterLabel(group, key) : { label: key, unit: '' }
              return (
                <Text key={key} variant="small">
                  {t('{name}: đề xuất {value}', { name: label, value: `${formatStoredNumber(value)}${unit}` })}
                </Text>
              )
            })}
            <Text variant="small" color={palette.textSecondary}>
              {t('Chuyên gia (hoặc chủ trại khi trang trại không có chuyên gia) quyết có áp đề xuất hay không.')}
            </Text>
          </View>
        </>
      )}
      {outcome === 'DEVICE_DAMAGED' && workOrder.damage && (
        <>
          <StatRow label={t('Bộ phận hỏng')} value={workOrder.damage.part} />
          <StatRow label={t('Thay tại chỗ')} value={workOrder.damage.replaced_on_site ? t('Đã thay') : t('Chưa thay')} />
        </>
      )}
      {outcome === 'NOT_RESOLVED' && workOrder.tried_note ? (
        <View style={styles.block}>
          <Text variant="small" color={palette.textSecondary}>
            {t('Những gì đã thử')}
          </Text>
          <Text variant="small">{workOrder.tried_note}</Text>
        </View>
      ) : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  block: { gap: Spacing.xs },
})
