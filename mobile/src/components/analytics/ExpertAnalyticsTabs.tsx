import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { AnalyticsTab } from '@/stores/farmPrefsStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

interface AnalyticsTabsProps {
  selected: AnalyticsTab
  onSelect: (tab: AnalyticsTab) => void
}

// Hàng tab nội bộ của màn Phân tích, dính đầu màn khi cuộn (đặc tả §3) — cùng kiểu chip tầng của màn Farm,
// nền Paper để khi dính không lộ nội dung cuộn phía sau
export function ExpertAnalyticsTabs({ selected, onSelect }: AnalyticsTabsProps) {
  const palette = usePalette()
  // Báo cáo mở bằng nút ở góc phải thanh trên của màn Phân tích, không nằm trong hàng tab
  const user = useAuthStore(state => state.user)
  const isExpert = canPerform(user, 'viewExpertQueue')

  return (
    <View style={[styles.row, { backgroundColor: palette.background }]} accessibilityRole="tablist">
      <ChoiceChips
        isFullBleed
        options={[
          ...(isExpert ? [{ id: 'verdicts' as const, label: t('Kiểm chứng') }] : []),
          { id: 'birds', label: t('Đàn chim') },
          { id: 'env', label: t('Môi trường') },
          { id: 'control', label: t('Điều khiển') },
          { id: 'harvest', label: t('Sản lượng') },
        ]}
        selectedId={selected}
        onSelect={onSelect}
        accessibilityLabel={t('Nội dung phân tích')}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
})
