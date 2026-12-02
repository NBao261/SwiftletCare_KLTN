import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import type { AnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import { ANALYTICS_GROUPS, getGroupLabel, getVisibleSections } from '@/utils/analyticsSection.utils'
import { t } from '@/utils/i18n.utils'

// Vạch chọn cao 44 (vùng chạm chuẩn), khung bọc thêm 4 mỗi phía
const SEGMENT_HEIGHT = 44
const TRACK_PADDING = Spacing.xs
// Tên nhóm dài ("Vận hành thiết bị") thu nhỏ chữ tối đa ngần này để vừa một dòng trên màn hẹp
const MIN_LABEL_SCALE = 0.8
// Tab mục con cao 44 (vùng chạm), gạch chân dày 2 dưới mục đang chọn
const SECTION_TAB_HEIGHT = 44
const UNDERLINE_HEIGHT = 2

interface AnalyticsTabsProps {
  scope: AnalyticsScope
}

// Điều hướng của màn Phân tích, dính đầu màn khi cuộn — chỉ hai tầng: hàng 1 là ba nhóm như web (khung xám, nhóm đang chọn
// nền trắng), hàng 2 là mục con dạng chữ có gạch chân (nhẹ hơn chip, không chồng thêm một hàng ô) — mỗi lần chỉ hiện một mục.
// Khoảng thời gian nằm ở nút góc tiêu đề thẻ (RangePickerButton), không thêm hàng chip
export function AnalyticsTabs({ scope }: AnalyticsTabsProps) {
  const palette = usePalette()
  const sections = getVisibleSections(scope.group, scope.permissions)

  return (
    <View style={[styles.wrap, { backgroundColor: palette.background }]}>
      <View style={[styles.track, { backgroundColor: palette.divider }]} accessibilityRole="tablist">
        {ANALYTICS_GROUPS.map(group => {
          const isSelected = group === scope.group
          const label = t(getGroupLabel(group, scope.permissions))
          return (
            <Pressable
              key={group}
              onPress={() => scope.selectGroup(group)}
              style={[styles.segment, isSelected && { backgroundColor: palette.surface }]}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={label}
            >
              <Text
                variant="body"
                weight={isSelected ? 'semiBold' : 'medium'}
                color={isSelected ? palette.text : palette.textSecondary}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={MIN_LABEL_SCALE}
              >
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {/* Nhóm chỉ có một mục (kỹ thuật viên: Sản lượng) thì không cần hàng mục con */}
      {sections.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.sectionScroll}
          contentContainerStyle={styles.sectionRow}
          accessibilityRole="tablist"
          accessibilityLabel={t('Chọn mục phân tích')}
        >
          {sections.map(section => {
            const isSelected = section.id === scope.tab
            const label = t(section.label)
            return (
              <Pressable
                key={section.id}
                onPress={() => scope.selectTab(section.id)}
                style={styles.sectionTab}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={label}
              >
                <Text variant="body" weight={isSelected ? 'semiBold' : 'regular'} color={isSelected ? palette.text : palette.textSecondary}>
                  {label}
                </Text>
                <View style={[styles.underline, isSelected && { backgroundColor: palette.text }]} />
              </Pressable>
            )
          })}
        </ScrollView>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.xs },
  track: { flexDirection: 'row', borderRadius: Radius.full, padding: TRACK_PADDING },
  segment: {
    flex: 1,
    height: SEGMENT_HEIGHT,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  // Hàng mục con chạy tràn tới mép màn hình, mục đầu vẫn thẳng lề
  sectionScroll: { marginHorizontal: -Spacing.lg },
  sectionRow: { paddingHorizontal: Spacing.lg, gap: Spacing.lg },
  sectionTab: { height: SECTION_TAB_HEIGHT, justifyContent: 'flex-end', gap: Spacing.sm },
  underline: { height: UNDERLINE_HEIGHT, borderRadius: Radius.full },
})
