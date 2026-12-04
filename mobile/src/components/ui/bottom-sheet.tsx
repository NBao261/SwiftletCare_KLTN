import { useEffect, type ReactNode } from 'react'
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native'
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler'
import { KeyboardAwareScrollView, KeyboardController } from 'react-native-keyboard-controller'
import Animated, {
  ReduceMotion,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { FormKeyboardToolbar, FORM_KEYBOARD_TOOLBAR_SPACE } from '@/components/common/FormKeyboardToolbar'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const HANDLE_WIDTH = 40
const HANDLE_HEIGHT = 4
// Vùng kéo ở đầu bảng: cao đủ ngón tay (44) dù thanh nắm chỉ cao 4
const GRAB_AREA_HEIGHT = 28
// Kéo xuống quá 120 px hoặc vuốt nhanh hơn 800 px/s thì đóng — thông số giao diện
const DISMISS_DISTANCE = 120
const DISMISS_VELOCITY = 800
// Màn không đóng bảng (đang gửi dở) thì sau 300 ms kéo bảng về chỗ cũ
const CLOSE_FALLBACK_MS = 300
const SLIDE_OUT = { duration: 200, reduceMotion: ReduceMotion.System }
const SPRING_BACK = { damping: 20, stiffness: 220, reduceMotion: ReduceMotion.System }
// Ô đang nhập cách mép trên thanh "Xong" một khoảng để thấy cả câu lỗi dưới ô
const KEYBOARD_GAP = Spacing.xl
// Nội dung cuối bảng (nút gửi) cách mép trên thanh "Xong" khi bàn phím mở
const TOOLBAR_CLEARANCE = Spacing.sm

interface BottomSheetProps {
  visible: boolean
  onClose: () => void
  children: ReactNode
  // Nút luôn thấy ở đáy bảng, ngoài vùng cuộn (ví dụ Từ chối / Chấp nhận của khuyến nghị). Chỉ dùng cho bảng không có ô nhập:
  // bảng có ô nhập đặt nút ngay dưới ô trong nội dung để nút nâng lên cùng ô khi bàn phím mở
  footer?: ReactNode
}

// Bảng trượt từ đáy màn lên: nền mờ hiện dần, bảng trắng bo 2 góc trên. Đóng bằng chạm nền mờ, nút Back hoặc kéo thanh nắm
// xuống. Nội dung cuộn trong bảng (bảng cao tối đa tới dưới thanh trạng thái). Bàn phím mở thì cuối nội dung có thêm một khoảng
// đúng bằng bàn phím (mode "layout" của react-native-keyboard-controller, theo dõi được bàn phím cả trong Modal): bảng cao lên nên
// ô đang nhập và nút gửi nằm trên bàn phím, kể cả bảng ngắn; bảng chạm trần thì ô đang nhập tự cuộn lên. Nút bấm được ngay lần
// chạm đầu. Bàn phím mở thì sát trên nó có thanh ‹ › "Xong" như các trang cài đặt (user, 04/12/2026), và chạm nền mờ chỉ đóng bàn
// phím, không đóng bảng: chữ vừa gõ vẫn còn trong ô; chạm nền mờ lần nữa mới đóng bảng
export function BottomSheet({ visible, onClose, children, footer }: BottomSheetProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()
  const translateY = useSharedValue(0)
  const maxHeight = windowHeight - insets.top - Spacing.xl
  const contentPaddingBottom = footer ? Spacing.lg : Spacing.lg + insets.bottom
  // Khoảng dưới nội dung khi bàn phím mở là phần đệm đáy cộng phần thêm này: đủ chỗ cho thanh "Xong" để thanh không che nút gửi
  const extraKeyboardSpace = Math.max(0, FORM_KEYBOARD_TOOLBAR_SPACE + TOOLBAR_CLEARANCE - contentPaddingBottom)

  // Mỗi lần mở bảng bắt đầu ở đúng chỗ, không giữ độ kéo của lần trước
  useEffect(() => {
    if (visible) translateY.set(0)
  }, [visible, translateY])

  // Chạm nền mờ lúc đang gõ: chỉ đóng bàn phím, giữ bảng và chữ đã nhập
  const handleBackdropPress = () => {
    if (KeyboardController.isVisible()) {
      void KeyboardController.dismiss()
      return
    }
    onClose()
  }

  const requestClose = () => {
    onClose()
    setTimeout(() => translateY.set(withSpring(0, SPRING_BACK)), CLOSE_FALLBACK_MS)
  }

  const pan = usePanGesture({
    onUpdate: event => {
      'worklet'
      translateY.set(Math.max(0, event.translationY))
    },
    onDeactivate: event => {
      'worklet'
      if (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY) {
        translateY.set(withTiming(windowHeight, SLIDE_OUT, () => scheduleOnRN(requestClose)))
        return
      }
      translateY.set(withSpring(0, SPRING_BACK))
    },
  })

  const dragStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.get() }] }))

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {/* Modal là cây giao diện riêng: cử chỉ kéo chỉ chạy khi có GestureHandlerRootView trong đó */}
      <GestureHandlerRootView style={styles.container}>
        {/* Nền mờ dùng token secondary (Ink mờ 55%) — không thêm màu mới */}
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: palette.secondary }]}
          onPress={handleBackdropPress}
          accessibilityRole="button"
          accessibilityLabel={t('Đóng')}
        />
        {/* Hiệu ứng trượt vào tự bỏ khi máy bật "Giảm chuyển động" (mặc định của reanimated) */}
        <Animated.View entering={SlideInDown.duration(250)} style={{ maxHeight }}>
          <Animated.View style={[styles.sheet, { backgroundColor: palette.surface, maxHeight }, dragStyle]}>
            <GestureDetector gesture={pan}>
              <View
                style={styles.grabArea}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel={t('Kéo xuống để đóng')}
              >
                <View style={[styles.handle, { backgroundColor: palette.border }]} />
              </View>
            </GestureDetector>
            <KeyboardAwareScrollView
              style={styles.scroll}
              contentContainerStyle={[styles.content, { paddingBottom: contentPaddingBottom }]}
              bottomOffset={FORM_KEYBOARD_TOOLBAR_SPACE + KEYBOARD_GAP}
              extraKeyboardSpace={extraKeyboardSpace}
              // Chế độ mặc định "insets" chỉ cuộn trong bảng, không đẩy bảng lên: bảng ngắn ở đáy màn bị bàn phím che ô nhập
              mode="layout"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {children}
            </KeyboardAwareScrollView>
            {footer && (
              <View
                style={[
                  styles.footer,
                  { paddingBottom: Spacing.lg + insets.bottom, borderTopColor: palette.divider },
                ]}
              >
                {footer}
              </View>
            )}
          </Animated.View>
        </Animated.View>
        {/* Đặt trong Modal, khung phủ cả màn: thanh nằm sát trên bàn phím */}
        <FormKeyboardToolbar />
      </GestureHandlerRootView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
  },
  grabArea: { height: GRAB_AREA_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  handle: {
    width: HANDLE_WIDTH,
    height: HANDLE_HEIGHT,
    borderRadius: Radius.full,
  },
  // Bảng cao vừa nội dung, chỉ cuộn khi nội dung dài hơn chiều cao tối đa
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: Spacing.lg, gap: Spacing.lg },
  footer: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, gap: Spacing.sm, borderTopWidth: BorderWidth.hairline },
})
