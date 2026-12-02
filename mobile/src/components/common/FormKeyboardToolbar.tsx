import { KeyboardToolbar } from 'react-native-keyboard-controller'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Cao của thanh trên bàn phím (KEYBOARD_TOOLBAR_HEIGHT của react-native-keyboard-controller, thư viện không xuất ra ngoài)
const TOOLBAR_HEIGHT = 42
// bottomOffset cho KeyboardAwareScrollView của màn có thanh này: ô đang nhập nằm trên cả thanh, không bị thanh che
export const FORM_KEYBOARD_BOTTOM_OFFSET = TOOLBAR_HEIGHT + Spacing.xl

// Thanh trên bàn phím của các trang cài đặt: ‹ › chuyển ô, "Xong" đóng bàn phím. Bàn phím số của iOS không có phím đóng, nên
// thiếu thanh này người dùng phải chạm ra ngoài — chạm trúng đầu mục thì mục thu lại và mất nút "Cập nhật"
export function FormKeyboardToolbar() {
  const palette = usePalette()
  // App chỉ có giao diện sáng (MOBILE_GUIDE 3.2): hai bộ màu như nhau, lấy từ token
  const colors = {
    primary: palette.text,
    disabled: palette.textSecondary,
    background: palette.surface,
    ripple: palette.surfaceStrong,
  }

  return (
    <KeyboardToolbar theme={{ light: colors, dark: colors }}>
      <KeyboardToolbar.Prev />
      <KeyboardToolbar.Next />
      <KeyboardToolbar.Done text={t('Xong')} />
    </KeyboardToolbar>
  )
}
