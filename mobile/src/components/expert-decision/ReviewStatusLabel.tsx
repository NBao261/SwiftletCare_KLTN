import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ChangeReviewStatus, ProposalStatus } from '@/types'
import { getReviewStatusLabel } from '@/utils/account.utils'
import { getReviewStatusTone, type ReviewStatusTone } from '@/utils/expertDecision.utils'

const DOT_SIZE = 8

interface ReviewStatusLabelProps {
  status: ChangeReviewStatus | ProposalStatus
}

// Trạng thái của một thay đổi tham số hay đề xuất hệ số: chấm màu + chữ, theo màu nhãn của web: chờ duyệt vàng, đã giữ / đã duyệt và
// áp dụng lime, đã hoàn tác / đã từ chối đỏ, chuyên gia đã chỉnh / đã bị thay thế xám — chỉ dùng token có sẵn
export function ReviewStatusLabel({ status }: ReviewStatusLabelProps) {
  const palette = usePalette()
  const dotColor: Record<ReviewStatusTone, string> = {
    pending: palette.statusWait,
    positive: palette.statusInProgress,
    negative: palette.severityCritical,
    neutral: palette.statusResolved,
  }

  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: dotColor[getReviewStatusTone(status)] }]} />
      <Text variant="small" weight="semiBold" numberOfLines={1}>
        {getReviewStatusLabel(status)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
