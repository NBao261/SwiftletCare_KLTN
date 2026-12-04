import { StyleSheet, View } from 'react-native'
import { ChangeRowList } from '@/components/expert-decision/ChangeRowList'
import { ReviewStatusLabel } from '@/components/expert-decision/ReviewStatusLabel'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ParameterReview } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import {
  getPersonName,
  getPlaceText,
  getReviewCardTitle,
  getReviewChangeRows,
  type PlaceDirectory,
} from '@/utils/expertDecision.utils'
import { getRoleLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

interface ParameterReviewCardProps {
  review: ParameterReview
  // Tên nhà, Zone đã tải (useZoneDirectory) để ghi nơi thay vì id
  directory: PlaceDirectory
}

// Thẻ một thay đổi tham số của chủ trại ở màn Quyết định chuyên gia, như thẻ cùng tên của web ở chế độ chỉ xem (EXPERT-FR-010): tên
// mục và trạng thái, nơi · người sửa · giờ, rồi từng tham số cũ → mới. Chủ trại chỉ xem; chuyên gia giữ hoặc hoàn tác ở màn của mình
export function ParameterReviewCard({ review, directory }: ParameterReviewCardProps) {
  const palette = usePalette()
  const rows = getReviewChangeRows(review)
  const place =
    getPlaceText(
      { zoneId: review.zone_id, houseId: review.house_id, isCamera: review.group === 'counting_ring' },
      directory,
    ) ?? t('Không xác định')
  // Backend chỉ trả id người sửa nên ghi tên vai trò như web
  const author = getPersonName(review.changed_by, getRoleLabel('FARM_OWNER'))

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="body" weight="semiBold" style={styles.title}>
          {getReviewCardTitle(review.group)}
        </Text>
        <ReviewStatusLabel status={review.status} />
      </View>
      <Text variant="small" color={palette.textSecondary}>
        <Text variant="small" weight="semiBold">
          {place}
        </Text>
        {` · ${author} · ${formatDateTime(review.updated_at || review.created_at)}`}
      </Text>
      {rows.length === 0 ? (
        <View style={[styles.notice, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" color={palette.textSecondary}>
            {t('Đã quay về giá trị cũ, không còn gì để duyệt')}
          </Text>
        </View>
      ) : (
        <ChangeRowList rows={rows} />
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  title: { flex: 1, minWidth: 0 },
  notice: { borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
})
