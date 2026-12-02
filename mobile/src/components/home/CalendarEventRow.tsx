import { Pressable, StyleSheet, View } from 'react-native'
import { CaretRightIcon, type Icon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

const ICON_BOX_SIZE = 36

interface CalendarEventRowProps {
  icon: Icon
  title: string
  // Tình trạng cần chú ý ("Quá hạn từ …", "Đến hạn"): dòng cam riêng ngay dưới tên; null là không có
  statusText?: string | null
  // Các dòng xám bên dưới: nơi (farm › nhà), khung giờ đếm…; mỗi dòng xuống hàng đủ chữ, không cắt
  lines: string[]
  onPress: () => void
  hasDivider: boolean
}

// Một dòng lịch ở Trang chủ chuyên gia (user, 02/12/2026): ô icon, rồi các dòng chữ xếp dọc — tên việc, tình trạng (cam), nơi, giờ —
// mỗi thứ một dòng và xuống hàng khi dài, nên không có cột bên phải chen làm tên bị cắt hay chữ tràn; mũi tên › ở mép phải
export function CalendarEventRow({ icon: RowIcon, title, statusText, lines, onPress, hasDivider }: CalendarEventRowProps) {
  const palette = usePalette()

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, statusText, ...lines].filter(Boolean).join(', ')}
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
    >
      <View style={[styles.iconBox, { backgroundColor: palette.surfaceStrong }]}>
        <RowIcon size={20} color={palette.text} />
      </View>
      <View style={styles.texts}>
        <Text variant="body" weight="medium">
          {title}
        </Text>
        {statusText && (
          <Text variant="small" weight="semiBold" color={palette.alert}>
            {statusText}
          </Text>
        )}
        {lines.map((line, index) => (
          <Text key={`${index}-${line}`} variant="small" color={palette.textSecondary}>
            {line}
          </Text>
        ))}
      </View>
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
  iconBox: {
    width: ICON_BOX_SIZE,
    height: ICON_BOX_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, minWidth: 0, gap: 2 },
})
