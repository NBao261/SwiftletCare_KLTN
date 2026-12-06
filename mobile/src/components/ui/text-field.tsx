import { useState, type Ref } from 'react'
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { EyeIcon, EyeSlashIcon, XCircleIcon, type Icon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  // Tên ô cho trình đọc màn hình; cũng là chữ gợi ý khi không truyền placeholder
  label: string
  // Icon bên trái ô (Phosphor)
  icon?: Icon
  // Lỗi của riêng ô này, hiện dưới ô
  error?: string | null
  // Viền cam dù không có câu lỗi riêng (lỗi chung của form)
  hasError?: boolean
  // Gợi ý dưới ô khi không có lỗi, ví dụ luật độ dài mật khẩu
  helperText?: string
  // Ô mật khẩu: ẩn chữ, có nút mắt để hiện
  isPassword?: boolean
  // Nút ⓧ bên phải khi ô có chữ: xoá hết chữ trong một chạm (gọi onChangeText('')) — ô email đăng nhập (user, 05/12/2026)
  isClearable?: boolean
  // Hiện label thành tiêu đề cố định phía trên ô (form nhiều ô số): gõ vào ô vẫn thấy ô đó là gì; khi đó không lặp label làm chữ gợi ý
  showsTitle?: boolean
  // Ô nằm trên nền trắng (sheet, card): nền Paper như ô của SettingsInput / ReasonSheet; mặc định nền trắng cho màn nền Paper
  isOnSurface?: boolean
  // Tùy biến kiểu dáng khung ngoài
  style?: StyleProp<ViewStyle>
  ref?: Ref<TextInputInstance>
}

const MULTILINE_MAX_HEIGHT = 144

// Ô nhập bo tròn hết cỡ, nền trắng trên màn Paper hoặc Paper trên sheet/card (isOnSurface) (hoặc Radius.lg khi multiline), icon bên trái; không viền, chỉ viền khi đang nhập hoặc lỗi
export function TextField({
  label,
  icon: LeadingIcon,
  error,
  hasError,
  helperText,
  isPassword = false,
  isClearable = false,
  showsTitle = false,
  isOnSurface = false,
  placeholder,
  style,
  ref,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const palette = usePalette()
  const [isFocused, setFocused] = useState(false)
  const [isPasswordVisible, setPasswordVisible] = useState(false)
  const isInvalid = Boolean(error) || Boolean(hasError)
  const borderColor = isInvalid ? palette.alert : isFocused ? palette.text : 'transparent'

  const isMultiline = Boolean(props.multiline)

  return (
    <View style={[styles.field, style]}>
      {showsTitle && (
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {label}
        </Text>
      )}
      <View
        style={[
          styles.box,
          { backgroundColor: isOnSurface ? palette.surfaceStrong : palette.surface, borderColor },
          isMultiline && styles.boxMultiline,
        ]}
      >
        {LeadingIcon && <LeadingIcon size={20} color={palette.textSecondary} />}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholder={placeholder ?? (showsTitle ? undefined : label)}
          placeholderTextColor={palette.textSecondary}
          secureTextEntry={isPassword && !isPasswordVisible}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: palette.text }, isMultiline && styles.inputMultiline]}
          onFocus={event => {
            setFocused(true)
            onFocus?.(event)
          }}
          onBlur={event => {
            setFocused(false)
            onBlur?.(event)
          }}
          {...props}
        />
        {isClearable && Boolean(props.value) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Xoá {label}', { label })}
            hitSlop={Spacing.md}
            onPress={() => props.onChangeText?.('')}
          >
            <XCircleIcon size={20} color={palette.textSecondary} weight="fill" />
          </Pressable>
        )}
        {isPassword && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPasswordVisible ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')}
            hitSlop={Spacing.md}
            onPress={() => setPasswordVisible(isVisible => !isVisible)}
          >
            {isPasswordVisible ? (
              <EyeIcon size={20} color={palette.textSecondary} />
            ) : (
              <EyeSlashIcon size={20} color={palette.textSecondary} />
            )}
          </Pressable>
        )}
      </View>
      {error ? (
        <Text variant="small" color={palette.alert} style={styles.note} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helperText ? (
        <Text variant="small" color={palette.textSecondary} style={styles.note}>
          {helperText}
        </Text>
      ) : error !== undefined ? (
        // Ô có kiểm lỗi (truyền error, kể cả null): giữ sẵn chỗ một dòng lỗi để lỗi hiện / mất khi gõ không đẩy các ô bên dưới
        <View style={styles.notePlaceholder} />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: Spacing.xs },
  // Cao tối thiểu 52 thay vì cố định: chữ dài xuống dòng thì ô cao theo, không tràn ra ngoài khung
  box: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
  },
  boxMultiline: {
    minHeight: 88,
    borderRadius: Radius.lg,
    alignItems: 'flex-start',
    paddingVertical: Spacing.sm,
  },
  input: { ...Typography.body, flex: 1, paddingVertical: Spacing.sm },
  // Ô nhiều dòng cao tối đa khoảng 6 dòng rồi cuộn trong ô, không đẩy form dài ra khi gõ ghi chú dài
  inputMultiline: {
    minHeight: 72,
    maxHeight: MULTILINE_MAX_HEIGHT,
    paddingVertical: 0,
    textAlignVertical: 'top',
  },
  // Thụt vào thẳng mép chữ trong ô bo tròn
  note: { paddingHorizontal: Spacing.lg },
  // Cao bằng một dòng chữ small (Typography.small.lineHeight)
  notePlaceholder: { height: Typography.small.lineHeight },
})
