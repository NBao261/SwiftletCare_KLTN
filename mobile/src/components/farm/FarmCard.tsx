import { StyleSheet, View } from 'react-native'
import { DotsThreeVerticalIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useActiveAlertCountsBySeverity } from '@/hooks/alert/useActiveAlertCountsBySeverity'
import { useFarmPrefs } from '@/hooks/farm/useFarmPrefs'
import { useFarmSummary } from '@/hooks/farm/useFarmSummary'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertSeverity, Farm } from '@/types'
import { resolveEntryHouseId } from '@/utils/houseOrder.utils'
import { t } from '@/utils/i18n.utils'
import { getSeverityLevel, getSeverityLevelLabel, SEVERITY_LEVELS } from '@/utils/severity.utils'

// Cao của thẻ để khung xương lúc tải đúng cỡ thẻ thật
export const FARM_CARD_HEIGHT = 140

interface FarmCardProps {
  farm: Farm
  // Bấm thẻ: mở màn nhà (nhà xem gần nhất của farm, không thì nhà đầu)
  onOpenHouse: (houseId: string) => void
  // Có quyền sửa farm hoặc nhà thì truyền: nút ⋮ mở Cài đặt trang trại; farm chưa có nhà thì bấm thẻ cũng mở đó để thêm nhà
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

// Thẻ một trang trại ở tab Trang trại: tên, số nhà và khu vực, thiết bị online, cảnh báo theo cấp; ⋮ mở cài đặt
export function FarmCard({ farm, onOpenHouse, onOpenSettings }: FarmCardProps) {
  const palette = usePalette()
  const { prefs } = useFarmPrefs()
  const housesQuery = useOrderedHouses(farm._id)
  const houses = housesQuery.houses
  const summaryQuery = useFarmSummary(houses.map(house => house._id))
  const severityQuery = useActiveAlertCountsBySeverity(farm._id)
  const summary = summaryQuery.summary
  const isDetailLoading = housesQuery.isLoading || summaryQuery.isLoading
  const entryHouseId = resolveEntryHouseId(houses, prefs.lastHouseIdByFarm[farm._id])

  const houseText = housesQuery.isLoading ? '_' : String(houses.length)
  const zoneText = isDetailLoading ? '_' : String(summary.zoneCount)
  const deviceText = isDetailLoading ? '_' : `${summary.deviceOnlineCount}/${summary.deviceCount}`
  const alertText = getAlertText(severityQuery.data)
  const isEmpty = !housesQuery.isLoading && houses.length === 0
  const handlePress = entryHouseId ? () => onOpenHouse(entryHouseId) : isEmpty ? onOpenSettings : undefined

  return (
    <Card
      style={styles.card}
      onPress={handlePress}
      accessibilityLabel={t('{farm}, {houses} nhà, {alerts}', { farm: farm.name, houses: houseText, alerts: alertText })}
      accessibilityHint={entryHouseId ? t('Mở nhà yến của trang trại') : undefined}
    >
      <View style={styles.row}>
        <Text variant="heading" numberOfLines={1} style={styles.flexText}>
          {farm.name}
        </Text>
        {onOpenSettings && (
          <IconButton icon={DotsThreeVerticalIcon} label={t('Cài đặt {farm}', { farm: farm.name })} onPress={onOpenSettings} />
        )}
      </View>
      <Text variant="body" weight="semiBold">
        {t('{houses} nhà · {zones} khu vực', { houses: houseText, zones: zoneText })}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {isEmpty
          ? t('Farm chưa có nhà yến')
          : t('{devices} thiết bị online · {alerts}', { devices: deviceText, alerts: alertText })}
      </Text>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flexText: { flex: 1 },
})
