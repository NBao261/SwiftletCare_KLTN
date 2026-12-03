import { StyleSheet, View } from 'react-native'
import { CaretRightIcon, type Icon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

const ICON_BOX_SIZE = 48
const ICON_SIZE = 24

interface HomeLinkCardProps {
  icon: Icon
  title: string
  // Dòng tóm tắt dưới tên mục, tối đa 2 dòng
  summary: string
  onPress: () => void
  accessibilityHint: string
}

// Một mục của Trang chủ mở sang màn chi tiết, cùng bố cục với khối "Khuyến nghị": ô vuông nền Ink bên trái (ở đây là biểu tượng thay
// cho số), tên mục và dòng tóm tắt, mũi tên ›
export function HomeLinkCard({ icon: IconComponent, title, summary, onPress, accessibilityHint }: HomeLinkCardProps) {
  const palette = usePalette()

  return (
    <Card style={styles.card} onPress={onPress} accessibilityLabel={`${title}: ${summary}`} accessibilityHint={accessibilityHint}>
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
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  iconBox: {
    width: ICON_BOX_SIZE,
    height: ICON_BOX_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
})
