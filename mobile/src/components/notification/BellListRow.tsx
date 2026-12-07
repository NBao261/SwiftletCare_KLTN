import { memo, useRef, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import * as Haptics from 'expo-haptics'
import { TrashIcon, type Icon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const DELETE_BUTTON_SIZE = 56
const DELETE_ACTION_WIDTH = DELETE_BUTTON_SIZE + Spacing.lg * 2

interface BellListRowProps {
  icon: Icon
  title: string
  // Dòng phụ dưới tiêu đề (nơi xảy ra của cảnh báo); không có thì bỏ
  subtitle?: string
  // "14:06 - 23/10/2026"
  time: string
  // Vị trí trong khung chung: dòng đầu bo góc trên, dòng cuối bo góc dưới và không có đường kẻ
  isFirst: boolean
  isLast: boolean
  // Dòng chưa đọc (chưa xử lý) chữ đậm; dòng đã đọc mờ đi — tiêu đề, icon màu chữ phụ; không có chấm đỏ (mọi role, user 05/12/2026)
  isUnread?: boolean
  // Nhãn trên một hàng riêng, phía trên tiêu đề (mức cảnh báo)
  leading?: ReactNode
  // Nút dưới phần chữ, sát lề trái chữ (Kết luận ›, Xác nhận ›, Cần xử lý ›): tiêu đề và nơi xảy ra có cả bề ngang
  trailing?: ReactNode
  onPress: () => void
  // Có thì vuốt sang trái hiện nút xoá tròn
  onDelete?: () => void
  accessibilityLabel: string
}

// Một dòng của chuông theo mẫu danh sách: các dòng nằm chung một khung trắng, ngăn bằng đường kẻ; icon nét bên trái, tiêu đề, dòng
// phụ, giờ - ngày. Dòng xoá được thì vuốt sang trái hiện nút xoá tròn màu đỏ
export const BellListRow = memo(function BellListRow({
  icon: RowIcon,
  title,
  subtitle,
  time,
  isFirst,
  isLast,
  isUnread = false,
  leading,
  trailing,
  onPress,
  onDelete,
  accessibilityLabel,
}: BellListRowProps) {
  const palette = usePalette()
  const swipeRef = useRef<SwipeableMethods>(null)
  const isFadedRead = !isUnread

  const row = (
    <Pressable
      onPress={onPress}
      style={[styles.row, { backgroundColor: palette.surface }, isFirst && styles.first, isLast && styles.last]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={onDelete ? t('Vuốt sang trái để xoá') : undefined}
    >
      <View style={[styles.inner, !isLast && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}>
        <RowIcon size={24} color={isFadedRead ? palette.textSecondary : palette.text} />
        <View style={styles.texts}>
          {/* Bố cục chung của dòng (user, 05/12/2026): mức độ / tiêu đề / vị trí / giờ ngày / nút */}
          {leading ? <View style={styles.leading}>{leading}</View> : null}
          <Text
            variant="body"
            weight={isUnread ? 'semiBold' : isFadedRead ? 'regular' : 'medium'}
            color={isFadedRead ? palette.textSecondary : palette.text}
            numberOfLines={2}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          <Text variant="small" color={palette.textSecondary}>
            {time}
          </Text>
          {trailing ? <View style={styles.trailingBelow}>{trailing}</View> : null}
        </View>
      </View>
    </Pressable>
  )

  if (!onDelete) return row

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      rightThreshold={DELETE_ACTION_WIDTH / 2}
      onSwipeableWillOpen={() => Haptics.selectionAsync().catch(() => undefined)}
      renderRightActions={() => (
        <View style={styles.deleteArea}>
          <Pressable
            onPress={() => {
              swipeRef.current?.close()
              onDelete()
            }}
            style={[styles.deleteButton, { backgroundColor: palette.deviceError }]}
            accessibilityRole="button"
            accessibilityLabel={t('Xoá thông báo')}
          >
            <TrashIcon size={24} color={palette.onInverse} weight="bold" />
          </Pressable>
        </View>
      )}
    >
      {row}
    </ReanimatedSwipeable>
  )
})

const styles = StyleSheet.create({
  row: { paddingHorizontal: Spacing.lg },
  first: { borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg },
  last: { borderBottomLeftRadius: Radius.lg, borderBottomRightRadius: Radius.lg },
  // Nút nằm dưới chữ: icon theo dòng đầu thay vì giữa khối
  inner: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md, paddingVertical: Spacing.md },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  // Nút dưới phần chữ: mặc định gọn theo nội dung; nút tự đặt alignSelf stretch thì rộng hết phần chữ
  trailingBelow: { alignSelf: 'stretch', alignItems: 'flex-start', marginTop: Spacing.xs },
  leading: { flexDirection: 'row' },
  deleteArea: { width: DELETE_ACTION_WIDTH, alignItems: 'center', justifyContent: 'center' },
  deleteButton: {
    width: DELETE_BUTTON_SIZE,
    height: DELETE_BUTTON_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
