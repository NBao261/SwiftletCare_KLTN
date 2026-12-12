import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native'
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
// Thanh kéo ngang: khi chọn tab, cuộn để tab đó cách mép trái một khoảng, tab trước nó vẫn ló ra cho biết còn kéo được
const SCROLL_LEAD = Spacing.xl

export interface UnderlineTabOption<T extends string> {
  id: T
  label: string
  // Số việc còn chờ: ô cam chữ trắng bên phải tên; 0 hoặc không truyền thì không hiện
  count?: number
  // Dòng phụ nhỏ, không đậm, dưới tên (vd. giờ của phiên đếm): tên khỏi bị kéo dài rồi tràn xuống dòng (user, 09/12/2026)
  caption?: string
}

interface UnderlineTabsProps<T extends string> {
  options: UnderlineTabOption<T>[]
  selectedId: T
  onSelect: (id: T) => void
  accessibilityLabel: string
  // Nhiều tab trên một thanh (user, 06/12/2026): ô rộng theo tên, một dòng, kéo ngang để xem thêm; không truyền thì các ô rộng bằng nhau
  isScrollable?: boolean
}

interface CellLayout {
  x: number
  width: number
}

// Thanh tab kiểu gạch chân (user, 01/12/2026): các ô rộng bằng nhau trên nền trang, đường kẻ mảnh bên dưới; tab đang chọn chữ Ink
// (cùng độ đậm với tab khác), vạch Lime trượt qua lại theo tab đang chọn (máy bật giảm chuyển động thì nhảy thẳng), tab khác chữ xám.
// isScrollable: ô rộng theo tên và cả thanh kéo ngang (tab Cảnh báo của chủ trại và kỹ thuật viên, 6 trạng thái)
export function UnderlineTabs<T extends string>({
  options,
  selectedId,
  onSelect,
  accessibilityLabel,
  isScrollable = false,
}: UnderlineTabsProps<T>) {
  const palette = usePalette()
  // Vị trí và bề ngang từng ô (đo khi ô dựng) — vạch trượt theo ô đang chọn
  const [cellLayouts, setCellLayouts] = useState<Record<string, CellLayout>>({})
  const scrollRef = useRef<ScrollViewInstance>(null)
  const indicatorX = useSharedValue(0)
  const indicatorWidth = useSharedValue(0)
  const indicatorStyle = useAnimatedStyle(() => ({
    width: indicatorWidth.get(),
    transform: [{ translateX: indicatorX.get() }],
  }))
  // selectedId không thuộc tab nào: không tab nào sáng, ẩn vạch
  const selectedLayout = cellLayouts[selectedId]
  const hasSelection = options.some(option => option.id === selectedId) && selectedLayout !== undefined

  // Vạch đã đặt lần đầu chưa; thanh kéo ngang đã cuộn tới tab nào, và người dùng đã tự vuốt thanh từ lần đổi tab đó chưa
  // (review PR, 07/12/2026)
  const hasPlacedIndicator = useRef(false)
  const scrolledToId = useRef<T | null>(null)
  const hasUserDragged = useRef(false)

  useEffect(() => {
    if (!selectedLayout) return
    // Lần đo đầu đặt thẳng vạch dưới tab đang chọn, không trượt từ mép trái; sau đó mới trượt
    if (hasPlacedIndicator.current) {
      indicatorX.set(withTiming(selectedLayout.x, SLIDE))
      indicatorWidth.set(withTiming(selectedLayout.width, SLIDE))
    } else {
      indicatorX.set(selectedLayout.x)
      indicatorWidth.set(selectedLayout.width)
    }
    // Đổi tab thì cuộn tới tab đó. Số đếm hiện ra hay đổi làm ô rộng ra cũng đo lại: chỉ cuộn theo khi người dùng chưa tự vuốt thanh,
    // để không kéo thanh về tab đang chọn lúc họ đang xem các tab khác
    const isNewTab = scrolledToId.current !== selectedId
    if (isScrollable && (isNewTab || !hasUserDragged.current)) {
      scrollRef.current?.scrollTo({ x: Math.max(0, selectedLayout.x - SCROLL_LEAD), animated: hasPlacedIndicator.current })
      scrolledToId.current = selectedId
      hasUserDragged.current = false
    }
    hasPlacedIndicator.current = true
  }, [selectedLayout, selectedId, isScrollable, indicatorX, indicatorWidth])

  const cells = options.map(option => {
    const isSelected = option.id === selectedId
    const count = option.count ?? 0
    return (
      <Pressable
        key={option.id}
        onPress={() => onSelect(option.id)}
        onLayout={event => {
          const { x, width } = event.nativeEvent.layout
          setCellLayouts(previous =>
            previous[option.id]?.x === x && previous[option.id]?.width === width
              ? previous
              : { ...previous, [option.id]: { x, width } },
          )
        }}
        style={[styles.cell, isScrollable ? styles.scrollCell : styles.equalCell]}
        accessibilityRole="tab"
        accessibilityState={{ selected: isSelected }}
        accessibilityLabel={[option.label, option.caption, count > 0 ? String(count) : null].filter(Boolean).join(', ')}
      >
        {/* Tên luôn hiện đủ: thanh ô bằng nhau thì dài xuống dòng (user, 05/12/2026), thanh kéo ngang thì một dòng, ô rộng theo tên.
            Cùng độ đậm ở mọi trạng thái để tên không rộng ra lúc bấm — tab đang chọn nhận ra bằng chữ Ink và vạch Lime */}
        <View style={isScrollable ? undefined : styles.labelBlock}>
          <Text
            variant="body"
            weight="semiBold"
            color={isSelected ? palette.text : palette.textSecondary}
            numberOfLines={isScrollable ? 1 : undefined}
            style={isScrollable ? undefined : styles.label}
          >
            {option.label}
          </Text>
          {option.caption ? (
            <Text variant="small" weight="regular" color={palette.textSecondary} numberOfLines={1} style={styles.caption}>
              {option.caption}
            </Text>
          ) : null}
        </View>
        {count > 0 && (
          <View style={[styles.count, { backgroundColor: palette.alert }]}>
            <Text variant="label" weight="bold" color={palette.onInverse}>
              {count > 99 ? '99+' : count}
            </Text>
          </View>
        )}
      </Pressable>
    )
  })

  const indicator = hasSelection && (
    <Animated.View
      style={[
        styles.indicator,
        isScrollable ? styles.scrollIndicator : styles.equalIndicator,
        { backgroundColor: palette.primary },
        indicatorStyle,
      ]}
      pointerEvents="none"
    />
  )

  if (isScrollable) {
    return (
      // collapsable={false}: khung chỉ có nhãn trợ năng, không có style, bị New Architecture gộp mất nên trình đọc màn hình không đọc
      // được tên thanh tab (vd. "Trạng thái cảnh báo")
      <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} collapsable={false}>
        {/* Đường kẻ mảnh nằm dưới thanh cuộn, vạch Lime trong thanh cuộn đè lên nó */}
        <View style={[styles.baseLine, { backgroundColor: palette.divider }]} />
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          onScrollBeginDrag={() => {
            hasUserDragged.current = true
          }}
        >
          {cells}
          {indicator}
        </ScrollView>
      </View>
    )
  }

  return (
    <View
      style={[styles.row, { borderBottomColor: palette.divider }]}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {cells}
      {indicator}
    </View>
  )
}

const styles = StyleSheet.create({
  // Đường kẻ mảnh chạy ngang dưới các tab
  row: { flexDirection: 'row', borderBottomWidth: BorderWidth.regular },
  cell: {
    minHeight: TAB_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  equalCell: { flex: 1, paddingHorizontal: Spacing.sm },
  // Ô rộng theo tên; ít tab thì các ô giãn ra cho kín thanh
  scrollCell: { flexGrow: 1, paddingHorizontal: Spacing.md },
  scrollContent: { flexGrow: 1 },
  baseLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: BorderWidth.regular },
  labelBlock: { flexShrink: 1, alignItems: 'center' },
  label: { flexShrink: 1, textAlign: 'center' },
  caption: { textAlign: 'center' },
  // Vạch của tab đang chọn đè lên đường kẻ mảnh; trượt bằng translateX
  indicator: { position: 'absolute', left: 0, height: INDICATOR_HEIGHT },
  // Thanh ô bằng nhau: đường kẻ là viền dưới của hàng nên vạch hạ xuống đúng bề dày viền
  equalIndicator: { bottom: -BorderWidth.regular },
  // Thanh kéo ngang: đường kẻ là một lớp riêng dưới đáy, vạch nằm sát đáy thanh cuộn
  scrollIndicator: { bottom: 0 },
  count: {
    minWidth: COUNT_SIZE,
    height: COUNT_SIZE,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
