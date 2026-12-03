import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { SettingsTable } from '@/components/farm/settings/SettingsTable'
import { RecommendationStatusLabel } from '@/components/recommendation/RecommendationStatusLabel'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Recommendation } from '@/types'
import { formatDate, formatDateTime } from '@/utils/date.utils'
import {
  describeRecommendationAction,
  describeRecommendationCondition,
  formatEvidenceChange,
  formatEvidenceValue,
  getRecommendationAction,
  getRecommendationRuleName,
} from '@/utils/recommendation.utils'
import { t } from '@/utils/i18n.utils'

interface RecommendationSheetProps {
  // null: sheet đóng
  recommendation: Recommendation | null
  houseName: string
  // Chủ trại và khuyến nghị còn chờ quyết định thì có hai nút ở đáy bảng
  canDecide: boolean
  isAccepting: boolean
  error?: string | null
  onAccept: () => void
  onReject: () => void
  onOpenWorkOrder: (workOrderId: string) => void
  onClose: () => void
}

// Một nhãn nhỏ xám và nội dung bên dưới
function Field({ label, children }: { label: string; children: string }) {
  const palette = usePalette()
  return (
    <View style={styles.field}>
      <Text variant="small" weight="semiBold" color={palette.textSecondary}>
        {label}
      </Text>
      <Text variant="body">{children}</Text>
    </View>
  )
}

// Chi tiết một khuyến nghị (EXPERT-FR-017…019), như khung chi tiết của web: trạng thái và ngày phát hiện; nhà, điều kiện, đề xuất khi
// chấp nhận; bằng chứng từng ngày; quyết định (lúc nào, lý do từ chối, phiếu công việc, mục chờ chuyên gia duyệt); hiệu quả sau 7 ngày
// (trước, sau, thay đổi, có cải thiện không). Nút Từ chối / Chấp nhận luôn thấy ở đáy bảng
export function RecommendationSheet({
  recommendation,
  houseName,
  canDecide,
  isAccepting,
  error,
  onAccept,
  onReject,
  onOpenWorkOrder,
  onClose,
}: RecommendationSheetProps) {
  const palette = usePalette()
  if (!recommendation) return null

  const isOpen = recommendation.status === 'OPEN'
  const action = getRecommendationAction(recommendation)
  const effect = recommendation.effect
  const reviewCount = recommendation.review_ids?.length ?? 0

  return (
    <BottomSheet
      visible
      onClose={isAccepting ? () => undefined : onClose}
      footer={
        canDecide && isOpen ? (
          <>
            <FormMessage message={error} />
            <View style={styles.actions}>
              <Button label={t('Từ chối')} variant="outline" onPress={onReject} disabled={isAccepting} style={styles.flex} />
              <Button label={t('Chấp nhận')} onPress={onAccept} loading={isAccepting} style={styles.flex} />
            </View>
          </>
        ) : undefined
      }
    >
      <View style={styles.header}>
        <Text variant="heading">{getRecommendationRuleName(recommendation)}</Text>
        <View style={styles.statusRow}>
          <RecommendationStatusLabel status={recommendation.status} />
          <Text variant="small" color={palette.textSecondary}>
            {t('Phát hiện ngày {date}', { date: formatDate(recommendation.raised_for) })}
          </Text>
        </View>
      </View>

      <Field label={t('Nhà yến')}>{houseName}</Field>
      <Field label={t('Điều kiện')}>{describeRecommendationCondition(recommendation)}</Field>
      <Field label={t('Đề xuất khi chấp nhận')}>{describeRecommendationAction(action)}</Field>
      {action?.type === 'PARAMETER_CHANGE' && isOpen && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Trang trại có chuyên gia thì mỗi Zone có một mục chờ chuyên gia duyệt.')}
        </Text>
      )}

      <View style={styles.section}>
        <Text variant="body" weight="semiBold">
          {t('Bằng chứng')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Giá trị từng ngày trong các ngày xét, so với giá trị của luật ({value}).', {
            value: formatEvidenceValue(recommendation, recommendation.evidence.value),
          })}
        </Text>
        <SettingsTable
          columns={[
            { label: t('Ngày'), flex: 1.2 },
            { label: t('Giá trị'), align: 'right' },
          ]}
          rows={recommendation.evidence.days.map(day => ({
            id: day.date,
            cells: [{ text: formatDate(day.date) }, { text: formatEvidenceValue(recommendation, day.value) }],
          }))}
          emptyText={t('Chưa có số liệu')}
        />
      </View>

      {recommendation.decided_at && (
        <View style={styles.section}>
          <Text variant="body" weight="semiBold">
            {t('Quyết định')}
          </Text>
          <Text variant="small">{t('Quyết định lúc {date}', { date: formatDateTime(recommendation.decided_at) })}</Text>
          {recommendation.reject_reason ? <Field label={t('Lý do từ chối')}>{recommendation.reject_reason}</Field> : null}
          {reviewCount > 0 && <Text variant="small">{t('Đã gửi {n} mục chờ chuyên gia duyệt.', { n: reviewCount })}</Text>}
          {recommendation.work_order_id && (
            <Button
              label={t('Xem phiếu công việc')}
              variant="outline"
              size="sm"
              onPress={() => onOpenWorkOrder(recommendation.work_order_id as string)}
              style={styles.inlineButton}
            />
          )}
        </View>
      )}

      {/* Hiệu quả: trung bình 7 ngày sau so với 7 ngày trước ngày chấp nhận (EXPERT-FR-019) */}
      {effect && (
        <View style={styles.section}>
          <Text variant="body" weight="semiBold">
            {t('Hiệu quả sau 7 ngày')}
          </Text>
          <View>
            <StatRow label={t('7 ngày trước')} value={formatEvidenceValue(recommendation, effect.before)} />
            <StatRow label={t('7 ngày sau')} value={formatEvidenceValue(recommendation, effect.after)} />
            <StatRow label={t('Thay đổi')} value={formatEvidenceChange(recommendation, effect.change)} />
            <StatRow
              label={t('Kết quả')}
              value={effect.improved === null ? t('Thiếu số để so sánh') : effect.improved ? t('Có cải thiện') : t('Chưa cải thiện')}
            />
          </View>
        </View>
      )}

      {isOpen && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Khuyến nghị chưa quyết định sẽ hết hạn sau 7 ngày.')}
        </Text>
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.md },
  field: { gap: Spacing.xs },
  section: { gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
  inlineButton: { alignSelf: 'flex-start' },
})
