import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Chiều cao một ô tab: đủ vùng chạm 44 (MOBILE_GUIDE 3.7)
const TAB_HEIGHT = 44
// Vạch Lime dưới tab đang chọn, trượt sang tab mới trong 220 ms (thông số giao diện)
const INDICATOR_HEIGHT = 3
const SLIDE = { duration: 220, reduceMotion: ReduceMotion.System }
const COUNT_SIZE = 20

export interface UnderlineTabOption<T extends string> {
  id: T
  label: string
  // Số việc còn chờ: ô cam chữ trắng bên phải tên; 0 hoặc không truyền thì không hiện
  count?: number
}

interface UnderlineTabsProps<T extends string> {
  options: UnderlineTabOption<T>[]
  selectedId: T
  onSelect: (id: T) => void
  accessibilityLabel: string
}

// Thanh tab kiểu gạch chân (user, 01/12/2026): các ô rộng bằng nhau trên nền trang, đường kẻ mảnh bên dưới; tab đang chọn chữ Ink
// đậm, vạch Lime trượt qua lại theo tab đang chọn (máy bật giảm chuyển động thì nhảy thẳng), tab khác chữ xám. Dùng ở màn nhà và tab
// Cảnh báo của chuyên gia
export function UnderlineTabs<T extends string>({ options, selectedId, onSelect, accessibilityLabel }: UnderlineTabsProps<T>) {
  const palette = usePalette()
  // Bề ngang một ô (đo khi hàng tab dựng) và vị trí vạch đang trượt
  const [tabWidth, setTabWidth] = useState(0)
  const indicatorX = useSharedValue(0)
  const indicatorStyle = useAnimatedStyle(() => ({ transform: [{ translateX: indicatorX.get() }] }))
  const selectedIndex = Math.max(
    0,
    options.findIndex(option => option.id === selectedId),
  )

  useEffect(() => {
    indicatorX.set(withTiming(selectedIndex * tabWidth, SLIDE))
  }, [selectedIndex, tabWidth, indicatorX])

  return (
    <View
      style={[styles.row, { borderBottomColor: palette.divider }]}
      onLayout={event => setTabWidth(event.nativeEvent.layout.width / Math.max(options.length, 1))}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map(option => {
        const isSelected = option.id === selectedId
        const count = option.count ?? 0
        return (
          <Pressable
            key={option.id}
            onPress={() => onSelect(option.id)}
            style={styles.cell}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={count > 0 ? `${option.label}, ${count}` : option.label}
          >
            <Text
              variant="body"
              weight={isSelected ? 'bold' : 'semiBold'}
              color={isSelected ? palette.text : palette.textSecondary}
              numberOfLines={1}
            >
              {option.label}
            </Text>
            {count > 0 && (
              <View style={[styles.count, { backgroundColor: palette.alert }]}>
                <Text variant="label" weight="bold" color={palette.onInverse}>
                  {count > 99 ? '99+' : count}
                </Text>
              </View>
            )}
          </Pressable>
        )
      })}
      {tabWidth > 0 && (
        <Animated.View
          style={[styles.indicator, { width: tabWidth, backgroundColor: palette.primary }, indicatorStyle]}
          pointerEvents="none"
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  // Đường kẻ mảnh chạy ngang dưới các tab
  row: { flexDirection: 'row', borderBottomWidth: BorderWidth.regular },
  cell: {
    flex: 1,
    minHeight: TAB_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  // Vạch của tab đang chọn đè lên đường kẻ mảnh; trượt bằng translateX
  indicator: { position: 'absolute', left: 0, bottom: -BorderWidth.regular, height: INDICATOR_HEIGHT },
  count: {
    minWidth: COUNT_SIZE,
    height: COUNT_SIZE,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
