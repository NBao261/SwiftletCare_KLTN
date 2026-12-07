import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CaretLeftIcon } from 'phosphor-react-native'
import { HeaderBackdrop } from '@/components/layout/HeaderBackdrop'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Chiều cao thanh header, tính dưới vùng an toàn (giờ, pin, tai thỏ / Dynamic Island)
export const APP_HEADER_HEIGHT = 52
const BACK_BUTTON_SIZE = 44

interface AppHeaderProps {
  title?: string
  // Nội dung bên trái thay cho tiêu đề, ví dụ ảnh đại diện + tên ở Trang chủ
  leading?: ReactNode
  // Có thì hiện nút quay lại bên trái
  onBack?: () => void
  // Mặc định: có nút quay lại thì căn giữa, không có thì căn trái (tiêu đề của tab)
  titleAlign?: 'center' | 'left'
  // Nút thao tác bên phải, ví dụ lọc hoặc thêm
  right?: ReactNode
  // Màn nền tối (khung video) truyền màu riêng; mặc định theo palette
  backgroundColor?: string
  foregroundColor?: string
  // Nền trang trí Lime + Ink nhạt (HeaderBackdrop) — tiêu đề các tab Trang trại, Cảnh báo, Nhà yến, Công việc
  isTinted?: boolean
}

// Header dùng chung: tự chừa vùng an toàn trên cùng bằng useSafeAreaInsets, không dùng padding cứng
export function AppHeader({
  title,
  leading,
  onBack,
  titleAlign = onBack ? 'center' : 'left',
  right,
  backgroundColor,
  foregroundColor,
  isTinted = false,
}: AppHeaderProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const textColor = foregroundColor ?? palette.text
  const isCentered = titleAlign === 'center'
  // Bề rộng thật của cụm nút bên phải: tiêu đề căn giữa chừa đúng chừng đó ở cả hai bên, để tên dài cắt "…" trước khi chạm các nút
  // (màn nhà có 3 nút: chuông, phân tích, cài đặt — user, 05/12/2026)
  const [rightWidth, setRightWidth] = useState(0)
  const centeredInset = Spacing.lg + Math.max(BACK_BUTTON_SIZE, rightWidth) + Spacing.md

  return (
    <View style={[{ paddingTop: insets.top, backgroundColor: backgroundColor ?? palette.background }, isTinted && styles.tinted]}>
      {isTinted && <HeaderBackdrop />}
      <View style={styles.bar}>
        {onBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Quay lại')}
            hitSlop={Spacing.xs}
            onPress={onBack}
            style={[
              styles.backButton,
              // Nền sáng: nút tròn trắng không viền; nền tối (khung video) giữ viền màu chữ
              foregroundColor
                ? { borderWidth: BorderWidth.regular, borderColor: foregroundColor }
                : { backgroundColor: palette.surface },
            ]}
          >
            <CaretLeftIcon size={20} color={textColor} weight="bold" />
          </Pressable>
        )}

        {leading && <View style={styles.leading}>{leading}</View>}

        {!leading && title && (
          <Text
            variant="heading"
            weight="semiBold"
            color={textColor}
            numberOfLines={1}
            accessibilityRole="header"
            style={isCentered ? [styles.centeredTitle, { left: centeredInset, right: centeredInset }] : styles.leftTitle}
          >
            {title}
          </Text>
        )}

        <View style={styles.right} onLayout={event => setRightWidth(event.nativeEvent.layout.width)}>
          {right}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  // Vệt cong của nền trang trí không tràn ra ngoài tiêu đề
  tinted: { overflow: 'hidden' },
  bar: {
    height: APP_HEADER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  // Nút tròn, vùng chạm 44 × 44
  backButton: {
    width: BACK_BUTTON_SIZE,
    height: BACK_BUTTON_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leftTitle: { flex: 1 },
  leading: { flex: 1 },
  // Căn giữa theo cả thanh; khoảng chừa hai bên (left, right) tính theo cụm nút rộng hơn — nút quay lại hoặc các nút bên phải
  centeredTitle: { position: 'absolute', textAlign: 'center' },
  right: { marginLeft: 'auto', minWidth: BACK_BUTTON_SIZE, alignItems: 'flex-end' },
})
