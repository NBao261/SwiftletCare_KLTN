import { ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import type { Icon } from 'phosphor-react-native'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Chiều cao theo MOBILE_GUIDE 3.5: sm 36 · md 44 · lg 52
export const BUTTON_HEIGHTS = { sm: 36, md: 44, lg: 52 } as const
const BUTTON_PADDINGS = { sm: Spacing.lg, md: Spacing.lg, lg: Spacing.xl } as const

interface ButtonProps {
  label: string
  onPress: () => void
  // primary: nền lime; secondary: nền trắng không viền; outline: nền trắng viền border (nút phụ đặt trên nền trắng của sheet, card,
  // nơi secondary không nổi); inverse: nền Ink chữ trắng (trên khối màu); link: chữ gạch chân
  variant?: 'primary' | 'secondary' | 'outline' | 'inverse' | 'link'
  size?: keyof typeof BUTTON_HEIGHTS
  // Icon đứng sau chữ, ví dụ mũi tên "Xử lý ngay →"
  trailingIcon?: Icon
  loading?: boolean
  disabled?: boolean
  // Màu chữ thay màu mặc định của variant (link mặc định textSecondary; nút Đăng xuất chữ xanh lá)
  color?: string
  // Câu đọc cho trình đọc màn hình khi cần rõ hơn chữ trên nút
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
}

// Nút bấm theo MOBILE_GUIDE 3.5 — bo tròn hết cỡ, đang gửi request thì khoá nút
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  trailingIcon: TrailingIcon,
  loading = false,
  disabled = false,
  color,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const palette = usePalette()
  const isDisabled = disabled || loading
  const isLink = variant === 'link'
  // Cao tối thiểu theo cỡ nút: nút hẹp có chữ dài thì chữ xuống dòng trong nút, không tràn ra ngoài
  const filledStyle = [styles.filled, { minHeight: BUTTON_HEIGHTS[size], paddingHorizontal: BUTTON_PADDINGS[size] }]

  const variantStyle = {
    primary: [filledStyle, { backgroundColor: palette.primary }],
    secondary: [filledStyle, { backgroundColor: palette.surface }],
    outline: [filledStyle, { backgroundColor: palette.surface, borderWidth: BorderWidth.strong, borderColor: palette.border }],
    inverse: [filledStyle, { backgroundColor: palette.inverse }],
    link: styles.link,
  }[variant]

  const textColor =
    color ??
    {
      primary: palette.onPrimary,
      secondary: palette.text,
      outline: palette.text,
      inverse: palette.onInverse,
      link: palette.textSecondary,
    }[variant]

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={onPress}
      hitSlop={isLink ? Spacing.sm : undefined}
      style={[variantStyle, isDisabled && styles.disabled, style]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          <Text variant="button" color={textColor} style={[styles.label, isLink && styles.underline]}>
            {label}
          </Text>
          {TrailingIcon && <TrailingIcon size={16} color={textColor} weight="bold" />}
        </>
      )}
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  filled: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Chữ và icon đứng sau nằm cùng một hàng như các kiểu nút khác (không có row thì icon rớt xuống dưới chữ)
  link: { minHeight: 32, flexDirection: 'row', gap: Spacing.xs, alignItems: 'center', justifyContent: 'center' },
  label: { flexShrink: 1, textAlign: 'center' },
  underline: { textDecorationLine: 'underline' },
  disabled: { opacity: 0.5 },
})
