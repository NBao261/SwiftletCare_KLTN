import { Pressable, StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Ô chọn cao 44 (vùng chạm chuẩn), khung bọc thêm 4 mỗi phía
const SEGMENT_HEIGHT = 44
const TRACK_PADDING = Spacing.xs
// Tên dài thu nhỏ chữ tối đa ngần này để vừa một dòng trên màn hẹp
const MIN_LABEL_SCALE = 0.8

interface SegmentedTabsProps<Id extends string> {
  options: { id: Id; label: string }[]
  selectedId: Id
  onSelect: (id: Id) => void
  accessibilityLabel: string
}

// Tab tầng trên, cùng kiểu hàng nhóm của màn Phân tích (AnalyticsTabs): khung xám bo tròn, tab đang chọn nền trắng. Dùng khi bên
// dưới còn một hàng chip của tab con, để hai tầng không trông giống nhau
export function SegmentedTabs<Id extends string>({ options, selectedId, onSelect, accessibilityLabel }: SegmentedTabsProps<Id>) {
  const palette = usePalette()

  return (
    <View
      style={[styles.track, { backgroundColor: palette.divider }]}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(option => {
        const isSelected = option.id === selectedId
        return (
          <Pressable
            key={option.id}
            onPress={() => onSelect(option.id)}
            style={[styles.segment, isSelected && { backgroundColor: palette.surface }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={option.label}
          >
            <Text
              variant="body"
              weight={isSelected ? 'semiBold' : 'medium'}
              color={isSelected ? palette.text : palette.textSecondary}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={MIN_LABEL_SCALE}
            >
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: Radius.full, padding: TRACK_PADDING },
  segment: {
    flex: 1,
    height: SEGMENT_HEIGHT,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
})
