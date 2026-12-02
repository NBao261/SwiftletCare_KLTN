import { StyleSheet, View } from 'react-native'
import { DeviceStatTile } from '@/components/home/DeviceStatTile'
import { HomeSection } from '@/components/home/HomeSection'
import { ZoneThresholdStatTile } from '@/components/home/ZoneThresholdStatTile'
import { Spacing } from '@/constants/theme'
import { t } from '@/utils/i18n.utils'

// Khối tổng quan Trang chủ: 2 ô số liệu cộng mọi Farm của người dùng — thiết bị online, Zone ngoài ngưỡng (cảnh báo xem ở tab Cảnh báo)
export function OverviewStats() {
  return (
    <HomeSection title={t('Tổng quan nhà yến')}>
      <View style={styles.row}>
        <DeviceStatTile />
        <ZoneThresholdStatTile />
      </View>
    </HomeSection>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm },
})
