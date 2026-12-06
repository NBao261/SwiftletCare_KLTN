import { Pressable, StyleSheet, View } from 'react-native'
import { GearSixIcon } from 'phosphor-react-native'
import { AlertGlowFrame } from '@/components/common/AlertGlowFrame'
import { CARD_CORNER_BUTTON_SIZE, CARD_CORNER_HIT_SLOP, CardRings } from '@/components/farm/CardRings'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useActiveAlertCountsBySeverity } from '@/hooks/alert/useActiveAlertCountsBySeverity'
import { useFarmSummary } from '@/hooks/farm/useFarmSummary'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertSeverity, Farm } from '@/types'
import { t } from '@/utils/i18n.utils'
import { getSeverityLevel, getSeverityLevelLabel, SEVERITY_LEVELS } from '@/utils/severity.utils'

// Cao của thẻ để khung xương lúc tải đúng cỡ thẻ thật
export const FARM_CARD_HEIGHT = 140

interface FarmCardProps {
  farm: Farm
  // Bấm thẻ: mở danh sách nhà yến của farm, mỗi nhà một thẻ
  onOpen: () => void
  // Có quyền sửa farm thì truyền: nút bánh răng mở Cài đặt trang trại
  onOpenSettings?: () => void
}

// Câu cảnh báo theo 4 cấp như web; chưa tải xong thì "_"
function getAlertText(severityCounts: Record<AlertSeverity, number> | undefined): string {
  if (!severityCounts) return '_'
  const levelCounts = { P1: 0, P2: 0, P3: 0, P4: 0 }
  for (const severity of Object.keys(severityCounts) as AlertSeverity[]) {
    levelCounts[getSeverityLevel(severity)] += severityCounts[severity]
  }
  const activeLevels = SEVERITY_LEVELS.filter(level => levelCounts[level] > 0)
  if (activeLevels.length === 0) return t('Không có cảnh báo')
  return activeLevels.map(level => `${getSeverityLevelLabel(level)} ${levelCounts[level]}`).join(' · ')
}

// Thẻ một trang trại ở tab Trang trại (user, 05/12/2026): nền trắng, hai vòng Ink ở góc dưới phải (khác thẻ nhà), nút bánh răng
// (chỉ icon) ở góc trên phải; tên farm, số nhà và khu vực, thiết bị online, cảnh báo theo cấp. Bấm thẻ mở danh sách nhà của farm; bánh răng mở Cài đặt
// trang trại. Farm có cảnh báo đang mở thì thẻ có viền cam loang chạy quanh
export function FarmCard({ farm, onOpen, onOpenSettings }: FarmCardProps) {
  const palette = usePalette()
  const housesQuery = useOrderedHouses(farm._id)
  const houses = housesQuery.houses
  const summaryQuery = useFarmSummary(houses.map(house => house._id))
  const severityQuery = useActiveAlertCountsBySeverity(farm._id)
  const summary = summaryQuery.summary
  const isDetailLoading = housesQuery.isLoading || summaryQuery.isLoading

  const houseText = housesQuery.isLoading ? '_' : String(houses.length)
  const zoneText = isDetailLoading ? '_' : String(summary.zoneCount)
  const deviceText = isDetailLoading ? '_' : `${summary.deviceOnlineCount}/${summary.deviceCount}`
  const alertText = getAlertText(severityQuery.data)
  const isEmpty = !housesQuery.isLoading && houses.length === 0
  const hasAlert = Object.values(severityQuery.data ?? {}).some(count => count > 0)

  const card = (
    <Card
      style={styles.card}
      onPress={onOpen}
      hasPressEffect={false}
      accessibilityLabel={t('{farm}, {houses} nhà, {alerts}', { farm: farm.name, houses: houseText, alerts: alertText })}
      accessibilityHint={t('Mở danh sách nhà yến của trang trại')}
    >
      <CardRings outerColor={palette.farmCardRingOuter} innerColor={palette.farmCardRingInner} placement="bottomRight" />
      <View style={styles.topRow}>
        <Text variant="heading" weight="semiBold" numberOfLines={1} style={styles.name}>
          {farm.name}
        </Text>
        {onOpenSettings && (
          <Pressable
            style={styles.cornerButton}
            onPress={onOpenSettings}
            hitSlop={CARD_CORNER_HIT_SLOP}
            accessibilityRole="button"
            accessibilityLabel={t('Cài đặt {farm}', { farm: farm.name })}
          >
            <GearSixIcon size={24} color={palette.text} />
          </Pressable>
        )}
      </View>
      <View style={styles.summary}>
        <Text variant="body" weight="semiBold" color={palette.text}>
          {t('{houses} nhà · {zones} khu vực', { houses: houseText, zones: zoneText })}
        </Text>
        <Text
          variant="small"
          weight={hasAlert ? 'semiBold' : 'regular'}
          color={hasAlert ? palette.alert : palette.textSecondary}
          numberOfLines={1}
        >
          {isEmpty
            ? t('Farm chưa có nhà yến')
            : t('{devices} thiết bị online · {alerts}', { devices: deviceText, alerts: alertText })}
        </Text>
      </View>
    </Card>
  )
  return hasAlert ? <AlertGlowFrame>{card}</AlertGlowFrame> : card
}

const styles = StyleSheet.create({
  card: { height: FARM_CARD_HEIGHT, justifyContent: 'space-between', overflow: 'hidden' },
  // Tên và bánh răng cùng một hàng ngang
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  name: { flex: 1 },
  // Chỉ icon, không nền (user, 05/12/2026); ô 32 ngang hàng tên, hitSlop nới vùng chạm đủ 48 × 48
  cornerButton: {
    width: CARD_CORNER_BUTTON_SIZE,
    height: CARD_CORNER_BUTTON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: { gap: Spacing.xs },
})
