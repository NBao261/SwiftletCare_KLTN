import { StyleSheet, View } from 'react-native'
import { ArrowUpRightIcon, type Icon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Mọi ô cao bằng nhau: lề 16×2 + hàng icon 40 + khoảng + số 34 + nhãn 18
export const QUICK_STAT_TILE_HEIGHT = 140
const ICON_BOX_SIZE = 40
const ARROW_BOX_SIZE = 32

interface QuickStatTileProps {
  icon: Icon
  label: string
  // Số việc / cảnh báo; undefined là chưa có số (lỗi tải) — hiện "_"
  count: number | undefined
  isLoading?: boolean
  onPress: () => void
  accessibilityHint: string
}

// Ô số nhanh ở Trang chủ chuyên gia (user, 02/12/2026, theo ảnh mẫu ô 2×2): icon trong ô vuông bo góc ở góc trái, nút ↗ ở góc
// phải, số lớn và nhãn ở dưới. Số > 0 là cảnh báo hoặc việc chờ bạn nên tô cam; 0 là không có gì, chữ xám. Chạm cả ô mở danh sách đầy đủ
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
      <View style={styles.topRow}>
        <View style={[styles.iconBox, { backgroundColor: palette.surfaceStrong }]}>
          <TileIcon size={20} color={palette.text} weight="bold" />
        </View>
        <View style={[styles.arrowBox, { backgroundColor: palette.surfaceStrong }]}>
          <ArrowUpRightIcon size={16} color={palette.text} weight="bold" />
        </View>
      </View>
      <View>
        <Text variant="title" color={hasWork ? palette.alert : palette.textSecondary} numberOfLines={1}>
          {countText}
        </Text>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { height: QUICK_STAT_TILE_HEIGHT, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  // Nền icon vuông bo góc, cùng kiểu ô icon ở các dòng danh sách (user, 02/12/2026)
  iconBox: {
    width: ICON_BOX_SIZE,
    height: ICON_BOX_SIZE,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Riêng nút ↗ giữ hình tròn (user, 02/12/2026)
  arrowBox: {
    width: ARROW_BOX_SIZE,
    height: ARROW_BOX_SIZE,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
