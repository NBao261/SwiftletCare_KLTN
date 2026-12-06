import { StyleSheet, View } from 'react-native'
import type { Icon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Chiều cao ô để khung xương lúc tải đúng cỡ ô thật: lề 16×2 + số 34 + khoảng 8 + tên 22 + dòng phụ 2×18
export const HOME_TASK_TILE_HEIGHT = 132

interface HomeTaskTileProps {
  icon: Icon
  label: string
  // Dòng phụ dưới tên việc (đang mở, đến hạn, tên farm…), tối đa 2 dòng
  caption: string
  // Chưa tải được thì undefined: hiện "_" thay vì số giả
  count: number | undefined
  // Dòng phụ cam (ví dụ có kế hoạch quá hạn)
  isCaptionAlert?: boolean
  // Thay dòng phụ bằng vài dòng riêng, mỗi dòng có thể cam (ô Kiểm chứng: "Bạn kết luận" / "Chuyên gia kết luận")
  captionLines?: { text: string; isAlert?: boolean }[]
  // Số lớn tô cam khi nào; mặc định khi số > 0. Ô Kiểm chứng chỉ cam khi có phần chính chủ trại phải kết luận
  isCountAlert?: boolean
  isLoading: boolean
  onPress: () => void
  accessibilityHint: string
}

// Một ô của lưới "Việc cần làm" ở Trang chủ chủ trại (user, 05/12/2026): số lớn — cam khi còn việc chờ bạn, Ink khi đã hết —, icon
// xám ở góc, tên việc và dòng phụ; chạm mở màn của việc đó
export function HomeTaskTile({
  icon: IconComponent,
  label,
  caption,
  count,
  isCaptionAlert = false,
  captionLines,
  isCountAlert,
  isLoading,
  onPress,
  accessibilityHint,
}: HomeTaskTileProps) {
  const palette = usePalette()
  if (isLoading) {
    return (
      <View style={styles.tile}>
        <Skeleton width="100%" height={HOME_TASK_TILE_HEIGHT} />
      </View>
    )
  }
  const hasWork = isCountAlert ?? (count ?? 0) > 0
  const countText = count === undefined ? '_' : String(count)

  return (
    <Card
      style={[styles.tile, styles.card]}
      onPress={onPress}
      accessibilityLabel={`${label}: ${countText}, ${caption}`}
      accessibilityHint={accessibilityHint}
    >
      <View style={styles.topRow}>
        <Text variant="title" weight="semiBold" color={hasWork ? palette.alert : palette.text}>
          {countText}
        </Text>
        <IconComponent size={20} color={palette.textSecondary} />
      </View>
      <View style={styles.texts}>
        {/* Tên việc xuống dòng khi dài ("Kiểm chứng cảnh báo"), không cắt "…" */}
        <Text variant="body" weight="semiBold" numberOfLines={2}>
          {label}
        </Text>
        {captionLines ? (
          captionLines.map(line => (
            <Text
              key={line.text}
              variant="small"
              weight={line.isAlert ? 'semiBold' : 'regular'}
              color={line.isAlert ? palette.alert : palette.textSecondary}
              numberOfLines={1}
            >
              {line.text}
            </Text>
          ))
        ) : (
          <Text variant="small" color={isCaptionAlert ? palette.alert : palette.textSecondary} numberOfLines={2}>
            {caption}
          </Text>
        )}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  tile: { flex: 1 },
  card: { minHeight: HOME_TASK_TILE_HEIGHT, gap: Spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  texts: { gap: 2 },
})
