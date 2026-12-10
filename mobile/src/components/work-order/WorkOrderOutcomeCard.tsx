import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { ReviewDecisionSheets } from '@/components/review/ReviewDecisionSheets'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ParameterReview, WorkOrder } from '@/types'
import { t } from '@/utils/i18n.utils'
import { buildWorkOrderReturnTo } from '@/utils/navigation.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import { getFalseAlertGroup, getOutcomeLabel, getProposalParameterLabel } from '@/utils/visitOutcome.utils'

interface WorkOrderOutcomeCardProps {
  workOrder: WorkOrder
  // Câu báo kết quả khi quyết đề xuất ngay từ phiếu, màn hiện bằng Toast
  onMessage: (message: string) => void
}

// Kết cục lần báo gần nhất của phiếu sửa chữa (OPS-FR-010), như khối Kết cục của web: báo động giả — số đo tại chỗ và giá trị đề
// xuất; thiết bị hỏng — bộ phận, đã thay tại chỗ chưa; chưa xử lý được — những gì đã thử. Phiếu chưa có kết cục thì không hiện.
// Đề xuất còn chờ quyết (OPS-FR-010) thì có nút mở sheet áp / bác; sheet tự chỉ đọc với người không quyết được
export function WorkOrderOutcomeCard({ workOrder, onMessage }: WorkOrderOutcomeCardProps) {
  const palette = usePalette()
  const { outcome } = workOrder
  const reviewId = outcome === 'FALSE_ALERT' ? (workOrder.false_alert?.review_id ?? null) : null
  // Đề xuất còn chờ của farm (cùng cache với hàng việc chờ); đã quyết thì không còn trong danh sách nên không có nút
  const decisions = useFarmsPendingDecisions(reviewId ? [workOrder.farm_id] : [], Boolean(reviewId))
  const pendingReview = reviewId ? decisions.reviews.find(review => review._id === reviewId) : undefined
  const [openedReview, setOpenedReview] = useState<ParameterReview | null>(null)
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
          </View>
          {pendingReview && (
            <Button
              label={t('Mở đề xuất')}
              variant="outline"
              size="sm"
              style={styles.button}
              onPress={() => setOpenedReview(pendingReview)}
            />
          )}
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
      <ReviewDecisionSheets
        review={openedReview}
        proposal={null}
        onCloseReview={() => setOpenedReview(null)}
        onCloseProposal={() => undefined}
        onDone={onMessage}
        returnTo={buildWorkOrderReturnTo(workOrder._id)}
        currentWorkOrderId={workOrder._id}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  block: { gap: Spacing.xs },
  button: { alignSelf: 'flex-start' },
})
