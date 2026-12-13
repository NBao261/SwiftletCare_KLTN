import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ParameterReview } from '@/types'
import { getReviewStatusLabel } from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import {
  buildProposalDraft,
  getEvidenceReasonLabel,
  getProposalFields,
  getReviewSourceLabel,
  hasProposedNumbers,
  readProposalValues,
} from '@/utils/review.utils'
import { formatRuleRange, formatStoredNumber } from '@/utils/settingsValidation.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'

interface ParameterProposalSheetProps {
  // null: sheet đóng
  review: ParameterReview | null
  // Nhà › Zone của đề xuất
  scopeText: string
  // Người xem quyết được không (chỉ chuyên gia, BR-22; farm chưa có chuyên gia thì đề xuất chờ): không thì chỉ đọc
  canDecide: boolean
  isApplying: boolean
  error?: string | null
  // values: số người quyết sửa lại, undefined là giữ số đề xuất
  onApply: (values: Record<string, number> | undefined) => void
  // Mở sheet nhập lý do bác
  onReject: () => void
  // Mở phiếu công việc mà đề xuất đến từ đó; null khi đề xuất không gắn phiếu
  onOpenWorkOrder: (() => void) | null
  onClose: () => void
}

// Đề xuất sửa thông số chưa áp (OPS-FR-010, EXPERT-FR-023): nguồn (kỹ thuật viên, chủ trại, rà soát báo động giả), nơi, lúc gửi, các
// ô số điền sẵn số đề xuất (sửa được, kiểm khoảng như Cài đặt nhà), các cảnh báo đã đếm của rà soát và phiếu công việc gốc. Áp thì
// giá trị đi qua đúng hàm sửa của nhóm; bác cần lý do. Như web, đề xuất không kèm số phải nhập số trước khi áp
export function ParameterProposalSheet({
  review,
  scopeText,
  canDecide,
  isApplying,
  error,
  onApply,
  onReject,
  onOpenWorkOrder,
  onClose,
}: ParameterProposalSheetProps) {
  const palette = usePalette()
  const fields = review ? getProposalFields(review) : []
  // Ô nhập theo mục đang mở: đổi mục thì dựng lại từ số đề xuất (đổi ngay trong lúc dựng, không qua effect)
  const [draftOf, setDraftOf] = useState<{ reviewId: string | null; draft: Record<string, string> }>({
    reviewId: null,
    draft: {},
  })
  const [formError, setFormError] = useState<string | null>(null)
  const reviewId = review?._id ?? null
  if (review && draftOf.reviewId !== reviewId) {
    setDraftOf({ reviewId, draft: buildProposalDraft(review) })
    setFormError(null)
  }
  const draft = draftOf.draft
  const isPending = review?.status === 'PROPOSED'

  const setValue = (key: string, text: string) => {
    setDraftOf(current => ({ ...current, draft: { ...current.draft, [key]: text } }))
    setFormError(null)
  }

  const handleApply = () => {
    if (!review) return
    if (fields.length === 0) {
      onApply(undefined)
      return
    }
    const result = readProposalValues(draft, fields)
    if ('error' in result) {
      setFormError(result.error)
      return
    }
    // Giữ nguyên số đề xuất thì không gửi values, để backend ghi đúng là áp đề xuất
    const isUnchanged =
      hasProposedNumbers(review) && fields.every(field => review.new_values?.[field.key] === result.values[field.key])
    onApply(isUnchanged ? undefined : result.values)
  }

  const closeUnlessBusy = () => {
    if (!isApplying) onClose()
  }

  return (
    <BottomSheet visible={review !== null} onClose={closeUnlessBusy}>
      {review && (
        <>
          <View style={styles.header}>
            <Text variant="heading">{t('Đề xuất sửa: {group}', { group: getParameterReviewGroupLabel(review.group) })}</Text>
            <Text variant="small" color={palette.textSecondary}>
              {isPending
                ? canDecide
                  ? t('Chưa áp, chờ bạn quyết')
                  : t('Chưa áp, chờ chuyên gia quyết')
                : getReviewStatusLabel(review.status)}
            </Text>
          </View>
          <View>
            <StatRow label={t('Nơi')} value={scopeText || '_'} />
            <StatRow label={t('Người đề xuất')} value={getReviewSourceLabel(review.source)} />
            <StatRow label={t('Lúc gửi')} value={formatDateTime(review.created_at)} />
          </View>

          {fields.length > 0 && (
            <View style={styles.block}>
              <Text variant="body" weight="semiBold">
                {hasProposedNumbers(review) ? t('Giá trị đề xuất') : t('Nhập giá trị mới')}
              </Text>
              {fields.map(field => (
                <TextField
                  key={field.key}
                  label={field.unit ? `${field.label} (${field.unit.trim()})` : field.label}
                  showsTitle
                  isOnSurface
                  keyboardType="decimal-pad"
                  value={draft[field.key] ?? ''}
                  onChangeText={text => setValue(field.key, text)}
                  editable={canDecide && isPending && !isApplying}
                  helperText={t('Đang dùng {current} · khoảng {range}', {
                    current: field.current === null ? '_' : formatStoredNumber(field.current),
                    range: formatRuleRange(field.rule),
                  })}
                />
              ))}
            </View>
          )}

          {(review.evidence?.length ?? 0) > 0 && (
            <View style={styles.block}>
              <Text variant="body" weight="semiBold">
                {t('Các cảnh báo đã đếm')}
              </Text>
              {review.evidence?.map(item => (
                <StatRow
                  key={item.alert_id}
                  label={`${formatDateTime(item.at)} · ${translateNotificationText(item.title)}`}
                  value={getEvidenceReasonLabel(item.false_by)}
                />
              ))}
            </View>
          )}

          {review.note && <StatRow label={t('Lý do bác')} value={review.note} />}
          {onOpenWorkOrder && (
            <Button label={t('Mở phiếu công việc')} variant="link" onPress={onOpenWorkOrder} disabled={isApplying} />
          )}

          <FormMessage message={formError ?? error} />
          {canDecide && isPending && (
            <View style={styles.actions}>
              <Button label={t('Bác')} variant="outline" onPress={onReject} disabled={isApplying} style={styles.flex} />
              <Button label={t('Áp dụng')} onPress={handleApply} loading={isApplying} style={styles.flex} />
            </View>
          )}
        </>
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  block: { gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
