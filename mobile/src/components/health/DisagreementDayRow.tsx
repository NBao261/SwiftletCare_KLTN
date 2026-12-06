import { StyleSheet, View } from 'react-native'
import { CaretRightIcon } from 'phosphor-react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { HealthStatusBadge } from '@/components/health/HealthStatusBadge'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HealthDisagreementDay } from '@/types'
import {
  HEALTH_SOURCES,
  formatHealthDate,
  formatHealthReason,
  formatIndicatorValue,
  getHealthSourceLabel,
  getHealthStatusLabel,
  getIndicatorLevelLabel,
} from '@/utils/healthDay.utils'
import { getRoleLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

interface DisagreementDayRowProps {
  day: HealthDisagreementDay
  hasDivider: boolean
  // Chạm dòng: mở chi tiết ngày (lý do, chỉ số, các lượt chấm)
  onPress: () => void
}

// Một ngày có đánh giá lệch (EXPERT-FR-022: kèm chỉ số và lý do của ngày): ngày, trạng thái hiện tại của hệ thống, từng người chấm —
// họ chọn gì, hệ thống lúc đó ra gì, lý do của hệ thống và ghi chú —, rồi bốn chỉ số trong ngày với mức của chúng. Giúp chuyên gia thấy
// mức nào không khớp thực tế trước khi chỉnh mức chỉ số của nhà
export function DisagreementDayRow({ day, hasDivider, onPress }: DisagreementDayRowProps) {
  const palette = usePalette()
  const indicators = day.indicators ?? {}

  return (
    <PressableScale
      onPress={onPress}
      style={[styles.row, hasDivider && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider }]}
      accessibilityRole="button"
      accessibilityLabel={t('Ngày khác hệ thống {date} · {house}', { date: formatHealthDate(day.date), house: day.house_name })}
    >
      <View style={styles.header}>
        <Text variant="body" weight="semiBold" style={styles.flex}>
          {formatHealthDate(day.date)}
        </Text>
        <HealthStatusBadge status={day.current_status} />
        <CaretRightIcon size={16} color={palette.textSecondary} />
      </View>
      {day.disagreements.map(item => (
        <View key={`${item.at}-${item.assessor.role}`} style={[styles.item, { backgroundColor: palette.surfaceStrong }]}>
          <Text variant="small" weight="semiBold">
            {t('{name} ({role}) chấm {rating}, hệ thống lúc đó {system}', {
              name: item.assessor.full_name ?? '_',
              role: getRoleLabel(item.assessor.role),
              rating: getHealthStatusLabel(item.rating),
              system: getHealthStatusLabel(item.snapshot_status),
            })}
          </Text>
          {item.snapshot_reasons.map(reason => (
            <Text key={`${reason.code}-${reason.source ?? ''}`} variant="small" color={palette.textSecondary}>
              {`· ${formatHealthReason(reason)}`}
            </Text>
          ))}
          {item.note ? <Text variant="small">{t('Ghi chú: {note}', { note: item.note })}</Text> : null}
        </View>
      ))}
      <View style={styles.indicators}>
        <Text variant="small" weight="semiBold">
          {t('Các chỉ số trong ngày')}
        </Text>
        {HEALTH_SOURCES.map(source => {
          const indicator = indicators[source]
          return (
            <StatRow
              key={source}
              label={getHealthSourceLabel(source)}
              value={`${formatIndicatorValue(source, indicator?.value ?? null)} · ${getIndicatorLevelLabel(indicator?.level ?? null)}`}
              isWarning={indicator?.level === 'CLEAR'}
            />
          )
        })}
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.sm, paddingVertical: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  item: { gap: Spacing.xs, padding: Spacing.md, borderRadius: Radius.md },
  indicators: { gap: Spacing.xs },
})
