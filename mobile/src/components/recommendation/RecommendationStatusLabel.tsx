import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RecommendationStatus } from '@/types'
import { getRecommendationStatusLabel } from '@/utils/label.utils'

const DOT_SIZE = 8

interface RecommendationStatusLabelProps {
  status: RecommendationStatus
}

// Trạng thái khuyến nghị: chấm màu + chữ, theo màu nhãn của web: chờ quyết định vàng, đã chấp nhận xanh dương, đã đo hiệu quả lime
// (đã xong việc), đã từ chối và hết hạn xám — chỉ dùng token trạng thái xử lý có sẵn
export function RecommendationStatusLabel({ status }: RecommendationStatusLabelProps) {
  const palette = usePalette()
  const dotColor: Record<RecommendationStatus, string> = {
    OPEN: palette.statusWait,
    ACCEPTED: palette.statusNew,
    MEASURED: palette.statusInProgress,
    REJECTED: palette.statusResolved,
    EXPIRED: palette.statusResolved,
  }

  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: dotColor[status] }]} />
      <Text variant="small" weight="semiBold" numberOfLines={1}>
        {getRecommendationStatusLabel(status)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
