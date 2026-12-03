import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { CHIP_LABEL_MAX_LENGTH } from '@/components/ui/choice-chip'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { truncateText } from '@/utils/name.utils'

const DOT_SIZE = 6
// Nút cao khoảng 36 (lề Spacing.sm + dòng chữ 20): nới vùng chạm cho đủ 44 (MOBILE_GUIDE 3.7)
const CHIP_HIT_SLOP = Spacing.xs

interface FilterChipProps {
  label: string
  accessibilityLabel: string
  onPress: () => void
  // Chấm cam cạnh tên, ví dụ có Zone đang có cảnh báo
  hasAlert?: boolean
  // Nút nằm trên nền Paper (hàng lọc của màn) hay trong card trắng: trong card thì nền Paper để vẫn thấy nút, như ChoiceChip
  placement?: 'screen' | 'card'
}

// Nút lọc bo tròn: tên đang chọn và ▾, bấm mở bảng chọn (kể cả khi chỉ có một lựa chọn) — hàng lọc Nhà · Zone của màn nhà và
// Trang trại · Nhà của Trang chủ, cùng kiểu hàng lọc của tab Cảnh báo
export function FilterChip({ label, accessibilityLabel, onPress, hasAlert = false, placement = 'screen' }: FilterChipProps) {
  const palette = usePalette()
  return (
    <Pressable
      onPress={onPress}
      hitSlop={CHIP_HIT_SLOP}
      style={[styles.chip, { backgroundColor: placement === 'card' ? palette.surfaceStrong : palette.surface }]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Text variant="body" weight="semiBold" numberOfLines={1}>
        {truncateText(label, CHIP_LABEL_MAX_LENGTH)}
      </Text>
      {hasAlert && <View style={[styles.dot, { backgroundColor: palette.alert }]} />}
      <CaretDownIcon size={14} color={palette.text} weight="bold" />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
