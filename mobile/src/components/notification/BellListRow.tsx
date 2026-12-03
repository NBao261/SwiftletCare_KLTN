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
const UNREAD_DOT_SIZE = 8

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
  isUnread?: boolean
  // Cách đánh dấu đã đọc: 'dot' chấm đỏ cạnh dòng chưa đọc (mặc định); 'faded' không có chấm, dòng đã đọc mờ đi — tiêu đề, icon màu
  // chữ phụ (kỹ thuật viên, user 04/12/2026)
  readMarker?: 'dot' | 'faded'
  // Nhãn đứng trước tiêu đề (mức cảnh báo)
  leading?: ReactNode
  // Nút bên phải (Kết luận ›, Xác nhận ›)
  trailing?: ReactNode
  // Đặt nút dưới phần chữ, sát lề trái chữ, thay cho bên phải: tiêu đề và nơi xảy ra có cả bề ngang (kỹ thuật viên,
  // user 04/12/2026)
  isTrailingBelow?: boolean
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
  readMarker = 'dot',
  leading,
  trailing,
  isTrailingBelow = false,
  onPress,
  onDelete,
  accessibilityLabel,
}: BellListRowProps) {
  const palette = usePalette()
  const swipeRef = useRef<SwipeableMethods>(null)
  const isFadedRead = readMarker === 'faded' && !isUnread

  const row = (
    <Pressable
      onPress={onPress}
      style={[
        styles.row,
        { backgroundColor: palette.surface },
        isFirst && styles.first,
        isLast && styles.last,
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={onDelete ? t('Vuốt sang trái để xoá') : undefined}
    >
      <View
        style={[
          styles.inner,
          isTrailingBelow && styles.innerTop,
          !isLast && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider },
        ]}
      >
        <RowIcon size={24} color={isFadedRead ? palette.textSecondary : palette.text} />
        <View style={styles.texts}>
          <View style={styles.titleRow}>
            {leading}
            <Text
              variant="body"
              weight={isUnread ? 'semiBold' : isFadedRead ? 'regular' : 'medium'}
              color={isFadedRead ? palette.textSecondary : palette.text}
              numberOfLines={2}
              style={styles.flex}
            >
              {title}
            </Text>
          </View>
          {subtitle ? (
            <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          <Text variant="small" color={palette.textSecondary}>
            {time}
          </Text>
          {isTrailingBelow && trailing ? <View style={styles.trailingBelow}>{trailing}</View> : null}
        </View>
        {isTrailingBelow ? null : trailing}
        {isUnread && readMarker === 'dot' && (
          <View style={[styles.unreadDot, { backgroundColor: palette.notificationBadge }]} accessibilityLabel={t('Chưa đọc')} />
        )}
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
  inner: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  // Nút nằm dưới chữ: icon theo dòng đầu thay vì giữa khối
  innerTop: { alignItems: 'flex-start' },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
  trailingBelow: { alignSelf: 'flex-start', marginTop: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  unreadDot: { width: UNREAD_DOT_SIZE, height: UNREAD_DOT_SIZE, borderRadius: Radius.full },
  deleteArea: { width: DELETE_ACTION_WIDTH, alignItems: 'center', justifyContent: 'center' },
  deleteButton: {
    width: DELETE_BUTTON_SIZE,
    height: DELETE_BUTTON_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
