import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, View, type ViewInstance } from 'react-native'
import { KEYBOARD_HAS_ROUNDED_CORNERS, KeyboardEvents, KeyboardToolbar } from 'react-native-keyboard-controller'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Cao của thanh trên bàn phím (KEYBOARD_TOOLBAR_HEIGHT của react-native-keyboard-controller, thư viện không xuất ra ngoài)
const TOOLBAR_HEIGHT = 42
// Bàn phím bo góc (iOS 26) thì thư viện cho thanh nổi cách mép bàn phím 11 (OPENED_OFFSET, không xuất ra ngoài)
const FLOATING_GAP = 11
// Phần thanh chiếm phía trên mép bàn phím
export const FORM_KEYBOARD_TOOLBAR_SPACE = TOOLBAR_HEIGHT + (KEYBOARD_HAS_ROUNDED_CORNERS ? FLOATING_GAP : 0)
// bottomOffset cho KeyboardAwareScrollView của màn có thanh này: ô đang nhập nằm trên cả thanh, không bị thanh che
export const FORM_KEYBOARD_BOTTOM_OFFSET = FORM_KEYBOARD_TOOLBAR_SPACE + Spacing.xl

// Thanh trên bàn phím của các trang cài đặt và của mọi bảng trượt (BottomSheet): ‹ › chuyển ô, "Xong" đóng bàn phím, chữ đã gõ
// vẫn giữ trong ô. Bàn phím số của iOS không có phím đóng, nên thiếu thanh này người dùng phải chạm ra ngoài — chạm trúng đầu mục
// thì mục thu lại và mất nút "Cập nhật".
// Thư viện đặt thanh ở đáy khung chứa rồi nâng lên đúng bằng chiều cao bàn phím, nên khung chứa phải chạm đáy màn hình. Màn còn
// thanh tab (Tạo trang trại, Cài đặt trang trại) có khung dừng trên thanh tab, thanh "Xong" từng nổi cách bàn phím đúng bằng thanh
// tab (user, 04/12/2026): đo khoảng hở dưới khung chứa rồi hạ thanh xuống bằng khoảng đó
export function FormKeyboardToolbar() {
  const palette = usePalette()
  // Khung của cả màn hình ứng dụng, cùng hệ toạ độ với measureInWindow
  const screenFrame = useSafeAreaFrame()
  const anchorRef = useRef<ViewInstance>(null)
  const [bottomGap, setBottomGap] = useState(0)
  // App chỉ có giao diện sáng (MOBILE_GUIDE 3.2): hai bộ màu như nhau, lấy từ token
  const colors = {
    primary: palette.text,
    disabled: palette.textSecondary,
    background: palette.surface,
    ripple: palette.surfaceStrong,
  }

  const measureBottomGap = useCallback(() => {
    anchorRef.current?.measureInWindow((_x, y, _width, height) => {
      // Khung chưa gắn lên màn thì đo ra 0: giữ số cũ
      if (height <= 0) return
      setBottomGap(Math.max(0, Math.round(screenFrame.y + screenFrame.height - (y + height))))
    })
  }, [screenFrame.y, screenFrame.height])

  // Đo lại mỗi lần bàn phím sắp mở: thanh tab có thể vừa ẩn hay hiện từ lần đo trước
  useEffect(() => {
    const subscription = KeyboardEvents.addListener('keyboardWillShow', measureBottomGap)
    return () => subscription.remove()
  }, [measureBottomGap])

  return (
    <>
      {/* Lớp đo trong suốt phủ khung chứa: đáy lớp này là đáy khung, chạm xuyên qua */}
      <View ref={anchorRef} onLayout={measureBottomGap} pointerEvents="none" style={StyleSheet.absoluteFill} />
      <KeyboardToolbar offset={{ opened: bottomGap }} theme={{ light: colors, dark: colors }}>
        <KeyboardToolbar.Prev />
        <KeyboardToolbar.Next />
        <KeyboardToolbar.Done text={t('Xong')} />
      </KeyboardToolbar>
    </>
  )
}
