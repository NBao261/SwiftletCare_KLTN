import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import { ANALYTICS_GROUPS, type AnalyticsGroup, getGroupLabel, getVisibleSections } from '@/utils/analyticsSection.utils'
import { t } from '@/utils/i18n.utils'

interface AnalyticsTabsProps {
  scope: AnalyticsScope
}

// Điều hướng của màn Phân tích, dính đầu màn khi cuộn (user, 09/12/2026): hàng 1 là ba nhóm Môi trường · Thiết bị · So
// sánh nhà kiểu gạch chân (UnderlineTabs, vạch Lime trượt theo nhóm), hàng 2 là mục con của nhóm (Dự báo, So sánh Zone…) thành
// chip bo tròn kéo ngang (ChoiceChips) — mỗi lần chỉ hiện một mục. Khoảng thời gian nằm ở nút góc tiêu đề thẻ (RangePickerButton)
export function AnalyticsTabs({ scope }: AnalyticsTabsProps) {
  const palette = usePalette()
  const sections = getVisibleSections(scope.group, scope.permissions)

  return (
    <View style={[styles.wrap, { backgroundColor: palette.background }]}>
      <UnderlineTabs<AnalyticsGroup>
        options={ANALYTICS_GROUPS.map(group => ({ id: group, label: t(getGroupLabel(group, scope.permissions)) }))}
        selectedId={scope.group}
        onSelect={scope.selectGroup}
        accessibilityLabel={t('Nhóm phân tích')}
      />
      {/* Nhóm chỉ có một mục thì không cần hàng chip */}
      {sections.length > 1 && (
        <View style={styles.chipRow}>
          <ChoiceChips
            isFullBleed
            options={sections.map(section => ({ id: section.id, label: t(section.label) }))}
            selectedId={scope.tab}
            onSelect={scope.selectTab}
            accessibilityLabel={t('Chọn mục phân tích')}
          />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  // Khoảng dưới cùng tách thanh khỏi nội dung, kể cả khi nhóm không có hàng chip
  wrap: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, paddingBottom: Spacing.md },
  chipRow: { paddingTop: Spacing.md },
})
