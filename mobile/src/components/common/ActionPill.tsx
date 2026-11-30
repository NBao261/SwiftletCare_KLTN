import { Pressable, StyleSheet } from 'react-native'
import { CaretRightIcon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

interface ActionPillProps {
  label: string
  onPress: () => void
  accessibilityLabel?: string
}

// Nút nhỏ dạng viên "Kết luận ›", "Xác nhận ›", "Mở phiếu ›" trong một dòng của chuông: chuyển tới đúng màn có thao tác đó.
// Nền Ink chữ trắng để nổi trên dòng trắng mà vẫn gọn
export function ActionPill({ label, onPress, accessibilityLabel }: ActionPillProps) {
  const palette = usePalette()

  return (
    <Pressable
      onPress={onPress}
      hitSlop={Spacing.sm}
      style={[styles.pill, { backgroundColor: palette.inverse }]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
    >
      <Text variant="small" weight="semiBold" color={palette.onInverse}>
        {label}
      </Text>
      <CaretRightIcon size={12} color={palette.onInverse} weight="bold" />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
})
