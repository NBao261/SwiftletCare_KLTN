import { StyleSheet, View } from 'react-native'
import { HarvestRow } from '@/components/home/HarvestRow'
import { HealthReportsRow } from '@/components/home/HealthReportsRow'
import { Card } from '@/components/ui/card'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Khung "Theo dõi" ở Trang chủ chủ trại (user, 05/12/2026): Sức khoẻ và báo cáo, Thu hoạch trong một khung trắng, kẻ ngăn giữa; tóm
// tắt theo nhà đang xem, chạm mở màn chi tiết như hai trang cùng tên của web
export function HomeFollowUpCard() {
  const palette = usePalette()

  return (
    <Card style={styles.card}>
      <HealthReportsRow />
      <View style={[styles.divider, { backgroundColor: palette.divider }]} />
      <HarvestRow />
    </Card>
  )
}

const styles = StyleSheet.create({
  // Lề nằm trong từng dòng để cả dòng bấm được
  card: { padding: 0, overflow: 'hidden' },
  divider: { height: BorderWidth.hairline * 2, marginHorizontal: Spacing.lg },
})
