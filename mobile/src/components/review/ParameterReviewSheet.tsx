import { Alert as NativeAlert, ScrollView, StyleSheet, View } from 'react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ParameterReview } from '@/types'
import { describeReviewChanges } from '@/utils/account.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getParameterReviewGroupLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

// Phần nội dung cuộn được tối đa cao chừng này để các nút quyết định luôn thấy
const CONTENT_MAX_HEIGHT = 360

interface ParameterReviewSheetProps {
  // null: sheet đóng
  review: ParameterReview | null
  // Nhà › Zone hoặc camera của thay đổi
  scopeText: string
  isAccepting: boolean
  isReverting: boolean
  error?: string | null
  onAccept: () => void
  onRevert: () => void
  // null: không mở được mục sửa (chưa biết nhà của mục)
  onEdit: (() => void) | null
  onClose: () => void
}

// Một thay đổi chủ trại đã áp (BR-22 nhóm A) chờ chuyên gia xem lại (EXPERT-FR-010): nhóm, nơi, lúc sửa, giá trị cũ → mới.
// Chuyên gia chấp thuận, hoàn nguyên về giá trị trước lần sửa đầu (hỏi lại một lần) hoặc mở mục đó để chỉnh thêm
export function ParameterReviewSheet({
  review,
  scopeText,
  isAccepting,
  isReverting,
  error,
  onAccept,
  onRevert,
  onEdit,
  onClose,
}: ParameterReviewSheetProps) {
  const palette = usePalette()
  const isBusy = isAccepting || isReverting
  const lines = review ? describeReviewChanges(review) : []

  const confirmRevert = () =>
    NativeAlert.alert(
      t('Hoàn nguyên thay đổi?'),
      t('Giá trị trước lần sửa đầu của chủ trại được đặt lại và gửi xuống thiết bị. Chủ trại sẽ được báo.'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        { text: t('Hoàn nguyên'), style: 'destructive', onPress: onRevert },
      ],
    )

  // Đang gửi thì không cho đóng, để không mất câu báo kết quả
  const closeUnlessBusy = () => {
    if (!isBusy) onClose()
  }

  return (
    <BottomSheet visible={review !== null} onClose={closeUnlessBusy}>
      {review && (
        <>
          <View style={styles.header}>
            <Text variant="heading">{getParameterReviewGroupLabel(review.group)}</Text>
            <Text variant="small" color={palette.textSecondary}>
              {t('Chủ trại đã áp, chờ bạn xem lại')}
            </Text>
          </View>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <View>
              <StatRow label={t('Nơi')} value={scopeText || '_'} />
              <StatRow label={t('Lúc sửa')} value={formatDateTime(review.updated_at || review.created_at)} />
            </View>
            <View style={styles.field}>
              <Text variant="body" weight="semiBold">
                {t('Thay đổi')}
              </Text>
              {lines.length === 0 ? (
                <Text variant="small">_</Text>
              ) : (
                lines.map((line, index) => (
                  <Text key={`${index}-${line}`} variant="small">
                    {line}
                  </Text>
                ))
              )}
            </View>
          </ScrollView>
          <FormMessage message={error} />
          <View style={styles.actions}>
            <Button
              label={t('Hoàn nguyên')}
              variant="outline"
              onPress={confirmRevert}
              loading={isReverting}
              disabled={isAccepting}
              style={styles.flex}
            />
            <Button label={t('Chấp thuận')} onPress={onAccept} loading={isAccepting} disabled={isReverting} style={styles.flex} />
          </View>
          {onEdit && <Button label={t('Chỉnh thêm')} variant="link" onPress={onEdit} disabled={isBusy} />}
        </>
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  scroll: { maxHeight: CONTENT_MAX_HEIGHT, flexGrow: 0 },
  body: { gap: Spacing.lg },
  field: { gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
