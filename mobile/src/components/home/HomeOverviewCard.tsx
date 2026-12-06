import { StyleSheet, View } from 'react-native'
import { DeviceStatRow } from '@/components/home/DeviceStatRow'
import { ZoneThresholdStatRow } from '@/components/home/ZoneThresholdStatRow'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

// Thẻ Tổng quan ở Trang chủ của chủ trại (user, 05/12/2026): nền trắng, nửa trên nằm trên dải loang Lime của đầu trang (HomeGlowTop);
// số trang trại và nhà yến, rồi hai dòng cộng mọi Farm — thiết bị online, khu vực ngoài ngưỡng — mỗi dòng mở bảng chi tiết (cảnh báo
// xem ở tab Cảnh báo)
export function HomeOverviewCard() {
  const palette = usePalette()
  const farmsQuery = useFarms()
  const housesQuery = useAllHouses()
  const farmText = farmsQuery.data ? String(farmsQuery.data.data.length) : '_'
  const houseText = housesQuery.isLoading || housesQuery.isError ? '_' : String(housesQuery.houses.length)

  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <Text variant="heading" weight="semiBold" accessibilityRole="header">
          {t('Tổng quan')}
        </Text>
        <Text variant="body" color={palette.textSecondary}>
          {t('{farms} trang trại · {houses} nhà yến', { farms: farmText, houses: houseText })}
        </Text>
      </View>
      <View>
        <DeviceStatRow />
        <View style={[styles.divider, { backgroundColor: palette.divider }]} />
        <ZoneThresholdStatRow />
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  head: { gap: Spacing.xs },
  divider: { height: BorderWidth.hairline * 2 },
})
