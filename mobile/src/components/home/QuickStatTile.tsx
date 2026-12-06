import { StyleSheet, View } from 'react-native'
import type { Icon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Mọi ô cao bằng nhau: lề 16×2 + số 34 + khoảng 8 + nhãn 2 dòng 22×2
export const QUICK_STAT_TILE_HEIGHT = 118

interface QuickStatTileProps {
  icon: Icon
  label: string
  // Số việc / cảnh báo; undefined là chưa có số (lỗi tải) — hiện "_"
  count: number | undefined
  isLoading?: boolean
  onPress: () => void
  accessibilityHint: string
}

// Ô số nhanh ở Trang chủ chuyên gia (ô 2×2; bố cục như ô việc của chủ trại từ 05/12/2026): số lớn trên trái, icon xám góc phải, tên
// đậm bên dưới. Số > 0 là cảnh báo hoặc việc chờ bạn nên tô cam; 0 là không có gì, chữ Ink. Chạm cả ô mở danh sách đầy đủ
export function QuickStatTile({
  icon: TileIcon,
  label,
  count,
  isLoading = false,
  onPress,
  accessibilityHint,
}: QuickStatTileProps) {
  const palette = usePalette()
  if (isLoading) return <Skeleton width="100%" height={QUICK_STAT_TILE_HEIGHT} radius={Radius.lg} />
  const hasWork = (count ?? 0) > 0
  const countText = count === undefined ? '_' : String(count)

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${label}: ${countText}`}
      accessibilityHint={accessibilityHint}
      style={styles.card}
    >
      {/* Bố cục như ô việc Trang chủ chủ trại (user, 05/12/2026): số lớn trên trái, icon xám góc phải, tên đậm bên dưới */}
      <View style={styles.topRow}>
        <Text variant="title" weight="semiBold" color={hasWork ? palette.alert : palette.text} numberOfLines={1}>
          {countText}
        </Text>
        <TileIcon size={20} color={palette.textSecondary} />
      </View>
      <Text variant="body" weight="semiBold" numberOfLines={2}>
        {label}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { minHeight: QUICK_STAT_TILE_HEIGHT, gap: Spacing.sm },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
})
