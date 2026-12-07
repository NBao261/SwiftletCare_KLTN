import { Pressable, StyleSheet, View } from 'react-native'
import { CaretRightIcon, type Icon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

const ICON_BOX_SIZE = 44
const ICON_SIZE = 22

interface HomeLinkRowProps {
  icon: Icon
  title: string
  // Dòng tóm tắt dưới tên mục, tối đa 2 dòng
  summary: string
  onPress: () => void
  accessibilityHint: string
}

// Một dòng của khung "Theo dõi" ở Trang chủ chủ trại (user, 05/12/2026): ô vuông nền Ink có biểu tượng Lime, tên mục và dòng tóm tắt,
// mũi tên ›; chạm mở màn chi tiết. Các dòng nằm chung một khung trắng, kẻ ngăn giữa (HomeFollowUpCard)
export function HomeLinkRow({ icon: IconComponent, title, summary, onPress, accessibilityHint }: HomeLinkRowProps) {
  const palette = usePalette()

  return (
    <Pressable
      style={styles.row}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${summary}`}
      accessibilityHint={accessibilityHint}
    >
      {/* Lime chỉ làm chữ, biểu tượng trên nền Ink */}
      <View style={[styles.iconBox, { backgroundColor: palette.inverse }]}>
        <IconComponent size={ICON_SIZE} color={palette.primary} weight="bold" />
      </View>
      <View style={styles.texts}>
        <Text variant="body" weight="semiBold">
          {title}
        </Text>
        <Text variant="small" color={palette.textSecondary} numberOfLines={2}>
          {summary}
        </Text>
      </View>
      <CaretRightIcon size={16} color={palette.textSecondary} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg },
  iconBox: {
    width: ICON_BOX_SIZE,
    height: ICON_BOX_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
})
