import { StyleSheet, View } from 'react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { ChoiceChip } from '@/components/ui/choice-chip'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { useVerdictStats } from '@/hooks/alert/useVerdictStats'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertType } from '@/types'
import {
  FILTERABLE_ALERT_TYPES,
  INFERRED_ALERT_TYPES,
  summarizeVerdictRates,
  type VerdictFilter,
  type VerdictListFilter,
} from '@/utils/alertList.utils'
import { getAlertTypeLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { getSeverityLevelLabel, SEVERITY_LEVELS, type SeverityLevel } from '@/utils/severity.utils'

interface VerdictFilterSheetProps {
  visible: boolean
  onClose: () => void
  scope: AlertsScope
  // Bộ lọc đang áp (useVerdictListData)
  filter: VerdictListFilter
  // Tab "Tất cả" lọc được mọi loại cảnh báo; tab theo kết luận chỉ loại suy luận
  verdict: VerdictFilter
  hasFilter: boolean
}

/** Bộ lọc phụ của trang kiểm chứng, gom vào một sheet mở từ nút phễu trên thanh tiêu đề (user, 02/12/2026: ba hàng chip rối mắt):
 * Zone (mọi phạm vi, như "Tất cả Zone" của web — 03/12/2026), loại cảnh báo suy luận, mức độ (Trung bình, Thấp); chạm là lọc ngay. Cuối sheet là tỷ lệ
 * xác nhận đúng theo loại của phạm vi đang xem (GET /alerts/verdict-stats, như web) */
export function VerdictFilterSheet({ visible, onClose, scope, filter, verdict, hasFilter }: VerdictFilterSheetProps) {
  const palette = usePalette()
  // Tỷ lệ: Zone đang lọc, không thì farm (đang xem một nhà thì farm của nhà đó — backend chưa tính theo nhà), mọi farm khi chưa chọn
  const statsQuery = useVerdictStats(scope.farmId, filter.zoneId ?? undefined, scope.farmId === null)
  const rates = summarizeVerdictRates(statsQuery.data ?? [])
  // Zone ở mọi phạm vi như web; một nhà chỉ một tầng thì không có gì để lọc
  const hasZoneFilter = scope.zoneChoices.length > 1

  // Chạm chip đang chọn thì bỏ lọc đó, chạm chip khác thì đổi
  const selectType = (type: AlertType) => scope.selectType(filter.type === type ? null : type)
  const selectLevel = (level: SeverityLevel) => scope.toggleSeverity(level)
  const selectZone = (zoneId: string) => scope.selectZone(filter.zoneId === zoneId ? null : zoneId)

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="heading">{t('Bộ lọc')}</Text>
      {hasZoneFilter && (
        <View style={styles.group}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t('Zone')}
          </Text>
          <View style={styles.chips}>
            {scope.zoneChoices.map(zone => (
              <ChoiceChip
                key={zone.id}
                label={zone.label}
                isSelected={filter.zoneId === zone.id}
                onPress={() => selectZone(zone.id)}
              />
            ))}
          </View>
        </View>
      )}
      <View style={styles.group}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Loại cảnh báo')}
        </Text>
        <View style={styles.chips}>
          {(verdict === 'any' ? FILTERABLE_ALERT_TYPES : INFERRED_ALERT_TYPES).map(type => (
            <ChoiceChip
              key={type}
              label={getAlertTypeLabel(type)}
              isSelected={filter.type === type}
              onPress={() => selectType(type)}
            />
          ))}
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Mức độ')}
        </Text>
        <View style={styles.chips}>
          {SEVERITY_LEVELS.map(level => (
            <ChoiceChip
              key={level}
              label={getSeverityLevelLabel(level)}
              isSelected={filter.level === level}
              onPress={() => selectLevel(level)}
            />
          ))}
        </View>
      </View>
      {rates.length > 0 && (
        <View style={styles.group}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {t('Tỷ lệ xác nhận đúng')}
          </Text>
          {rates.map(rate => (
            <View key={rate.type} style={styles.rateRow}>
              <Text variant="small" style={styles.flex}>
                {getAlertTypeLabel(rate.type)}
              </Text>
              <Text variant="small" weight="semiBold">
                {`${rate.percent}%`}
              </Text>
            </View>
          ))}
        </View>
      )}
      <View style={styles.actions}>
        {hasFilter && <Button label={t('Xoá lọc')} variant="outline" onPress={scope.clearSubFilters} style={styles.flex} />}
        <Button label={t('Xong')} onPress={onClose} style={styles.flex} />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  group: { gap: Spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  actions: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
