import { Pressable, StyleSheet, View } from 'react-native'
import { RecommendationStatusLabel } from '@/components/recommendation/RecommendationStatusLabel'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Recommendation } from '@/types'
import { formatDate } from '@/utils/date.utils'
import { getRecommendationStatusLabel } from '@/utils/label.utils'
import { describeRecommendationAction, getRecommendationAction, getRecommendationRuleName } from '@/utils/recommendation.utils'
import { t } from '@/utils/i18n.utils'

interface RecommendationRowProps {
  recommendation: Recommendation
  // Tên nhà của khuyến nghị (tra từ danh sách nhà); không tìm thấy thì "_"
  houseName: string
  hasDivider: boolean
  // Chủ trại và khuyến nghị còn chờ quyết định: nút "Xem và quyết định" nổi bật, như web
  canDecide: boolean
  onPress: () => void
}

// Một khuyến nghị, như dòng bảng của web: luật và nhà, trạng thái; đề xuất; ngày phát hiện; nút xem (và quyết định)
export function RecommendationRow({ recommendation, houseName, hasDivider, canDecide, onPress }: RecommendationRowProps) {
  const palette = usePalette()
  const ruleName = getRecommendationRuleName(recommendation)
  const actionText = describeRecommendationAction(getRecommendationAction(recommendation))
  const raisedText = t('Phát hiện ngày {date}', { date: formatDate(recommendation.raised_for) })
  const decides = canDecide && recommendation.status === 'OPEN'

  return (
    <Pressable
      onPress={onPress}
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityLabel={[ruleName, houseName, getRecommendationStatusLabel(recommendation.status), actionText, raisedText].join(', ')}
      accessibilityHint={t('Xem chi tiết khuyến nghị')}
    >
      <View style={styles.header}>
        <View style={styles.texts}>
          <Text variant="body" weight="semiBold" numberOfLines={2}>
            {ruleName}
          </Text>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
            {houseName}
          </Text>
        </View>
        <RecommendationStatusLabel status={recommendation.status} />
      </View>
      <Text variant="small" numberOfLines={2}>
        {actionText}
      </Text>
      <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
        {raisedText}
      </Text>
      <Button
        label={decides ? t('Xem và quyết định') : t('Xem chi tiết')}
        variant={decides ? 'primary' : 'outline'}
        size="sm"
        onPress={onPress}
        style={styles.button}
      />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.xs, paddingVertical: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  button: { marginTop: Spacing.sm },
})
