import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { formatShiftLine } from '@/utils/roster.utils'
import type { TechnicianHouseRow } from '@/utils/technicianHouse.utils'

interface TechnicianHouseCardProps {
  row: TechnicianHouseRow
  // Đang trong ca ở nhà này
  isOnShift: boolean
  // Số cảnh báo, thiết bị chưa tải được: hiện "_" thay vì số giả
  isDetailMissing: boolean
  onOpenHouse: () => void
  onOpenAlerts: () => void
}

// Thẻ một nhà được giao: tình trạng (cảnh báo, thiết bị mất kết nối), thiết bị online, ca của tôi; chạm thẻ mở màn nhà, nhà có
// cảnh báo thì thêm nút mở tab Cảnh báo lọc sẵn nhà đó
export function TechnicianHouseCard({ row, isOnShift, isDetailMissing, onOpenHouse, onOpenAlerts }: TechnicianHouseCardProps) {
  const palette = usePalette()
  const { house, farmName, openAlertCount, devices, health } = row
  const shifts = house.roster ?? []
  const alertCount = openAlertCount ?? 0

  const renderStatus = () => {
    if (isDetailMissing) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          _
        </Text>
      )
    }
    if (health === 'attention') {
      const parts = [
        alertCount > 0 ? t('{count} cảnh báo', { count: alertCount }) : null,
        devices.offline > 0 ? t('{count} mất kết nối', { count: devices.offline }) : null,
      ].filter(Boolean)
      return (
        <Text variant="small" weight="semiBold" color={palette.alert}>
          {parts.join(' · ')}
        </Text>
      )
    }
    return (
      <Text variant="small" color={palette.textSecondary}>
        {health === 'empty' ? t('Chưa có thiết bị') : t('Bình thường')}
      </Text>
    )
  }

  const deviceText = isDetailMissing
    ? t('Thiết bị online _')
    : t('Thiết bị online {online}/{total}', { online: devices.online, total: devices.total })

  return (
    <Card onPress={onOpenHouse} accessibilityHint={t('Mở màn nhà yến')}>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1}>
            {house.name}
          </Text>
          {farmName && (
            <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
              {farmName}
            </Text>
          )}
        </View>
        {renderStatus()}
      </View>
      <Text variant="small" color={palette.textSecondary}>
        {deviceText}
      </Text>
      {/* Ca của tôi: backend chỉ trả ca của chính kỹ thuật viên (AUTH-FR-014, "read own roster") */}
      <View style={[styles.shifts, { backgroundColor: palette.background }]}>
        <Text variant="small" weight="semiBold">
          {isOnShift ? t('Ca của tôi · đang trong ca') : t('Ca của tôi')}
        </Text>
        {shifts.length > 0 ? (
          shifts.map((shift, index) => (
            <Text key={`${shift.start}-${index}`} variant="small" color={palette.textSecondary}>
              {formatShiftLine(shift)}
            </Text>
          ))
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chưa có ca trực ở nhà này')}
          </Text>
        )}
      </View>
      {!isDetailMissing && alertCount > 0 && (
        <Button
          label={t('Xem {count} cảnh báo', { count: alertCount })}
          variant="outline"
          size="sm"
          onPress={onOpenAlerts}
          style={styles.alertButton}
        />
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  shifts: { borderRadius: Radius.md, padding: Spacing.sm, gap: Spacing.xs },
  alertButton: { alignSelf: 'flex-start' },
})
