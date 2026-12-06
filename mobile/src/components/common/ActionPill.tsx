import { Pressable, StyleSheet } from 'react-native'
import { CaretRightIcon } from 'phosphor-react-native'
import { BUTTON_HEIGHTS } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

interface ActionPillProps {
  label: string
  onPress: () => void
  accessibilityLabel?: string
  // pending: việc chờ người dùng xử lý — nền cam (user, 01/12/2026: cam cho cảnh báo, sự cố và việc chờ bạn)
  tone?: 'default' | 'pending'
  // Rộng hết chỗ chứa, cao bằng nút nhỏ (36), chữ giữa — dòng thông báo của chuông, cùng cỡ nút Xác nhận của dòng cảnh báo
  isFullWidth?: boolean
}

// Nút nhỏ dạng viên "Kết luận ›", "Xác nhận ›", "Mở phiếu ›" trong một dòng của chuông: chuyển tới đúng màn có thao tác đó.
// Nền Ink chữ trắng để nổi trên dòng trắng mà vẫn gọn
export function ActionPill({ label, onPress, accessibilityLabel, tone = 'default', isFullWidth = false }: ActionPillProps) {
  const palette = usePalette()

  return (
    <Pressable
      onPress={onPress}
      hitSlop={Spacing.sm}
      style={[
        styles.pill,
        isFullWidth && styles.fullWidth,
        { backgroundColor: tone === 'pending' ? palette.alert : palette.inverse },
      ]}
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
  fullWidth: { alignSelf: 'stretch', justifyContent: 'center', minHeight: BUTTON_HEIGHTS.sm },
})
