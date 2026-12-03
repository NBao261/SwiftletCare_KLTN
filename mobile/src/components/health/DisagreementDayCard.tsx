import { StyleSheet, View } from 'react-native'
import { ArrowsLeftRightIcon } from 'phosphor-react-native'
import { StatRow } from '@/components/analytics/StatRow'
import { HealthStatusBadge } from '@/components/health/HealthStatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HealthDisagreementDay, HealthDisagreementItem } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import {
  HEALTH_SOURCES,
  formatHealthDate,
  formatHealthReason,
  formatIndicatorValue,
  getDisagreementDirection,
  getHealthSourceLabel,
  getIndicatorLevelLabel,
} from '@/utils/healthDay.utils'
import { getRoleLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

interface DisagreementDayCardProps {
  day: HealthDisagreementDay
  // Mở mức chỉ số của nhà (Cài đặt nhà); không có thì không hiện nút
  onOpenLevels?: () => void
}

interface DisagreementItemBlockProps {
  item: HealthDisagreementItem
}

// Một lượt chấm lệch: ai chấm, lúc nào; mức người chấm ⇄ mức hệ thống lúc chấm và ai báo nặng hơn; ghi chú tại nhà; mức từng nguồn
// và lý do của hệ thống lúc chấm
function DisagreementItemBlock({ item }: DisagreementItemBlockProps) {
  const palette = usePalette()
  const isStricter = getDisagreementDirection(item.rating, item.snapshot_status) === 'STRICTER'
  const sourceLevels = HEALTH_SOURCES.filter(source => item.snapshot_levels?.[source] !== undefined)

  return (
    <View style={[styles.item, { backgroundColor: palette.surfaceStrong }]}>
      <Text variant="small" color={palette.textSecondary}>
        {t('{name} · {role} · lúc {time}', {
          name: item.assessor.full_name ?? t('Người đánh giá'),
          role: getRoleLabel(item.assessor.role),
          time: formatDateTime(item.at),
        })}
      </Text>
      <View style={styles.compareRow}>
        <View style={styles.compareSide}>
          <Text variant="small" color={palette.textSecondary}>
            {t('Người đánh giá')}
          </Text>
          <HealthStatusBadge status={item.rating} />
        </View>
        <ArrowsLeftRightIcon size={16} color={palette.textSecondary} />
        <View style={styles.compareSide}>
          <Text variant="small" color={palette.textSecondary}>
            {t('Hệ thống lúc đánh giá')}
          </Text>
          <HealthStatusBadge status={item.snapshot_status} />
        </View>
      </View>
      <Text variant="small" weight="semiBold" color={isStricter ? palette.alert : palette.text}>
        {isStricter ? t('Người đánh giá báo nặng hơn') : t('Hệ thống báo nặng hơn')}
      </Text>
      <Text variant="small" color={item.note ? palette.text : palette.textSecondary}>
        {item.note ? t('Ghi chú tại nhà yến: {note}', { note: item.note }) : t('Không có ghi chú tại nhà yến')}
      </Text>
      {sourceLevels.length > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Mức từng nguồn lúc đánh giá: {levels}', {
            levels: sourceLevels
              .map(source => `${getHealthSourceLabel(source)} ${getIndicatorLevelLabel(item.snapshot_levels?.[source] ?? null).toLowerCase()}`)
              .join(' · '),
          })}
        </Text>
      )}
      {item.snapshot_reasons.map((reason, index) => (
        <Text key={`${reason.code}-${reason.source ?? ''}-${index}`} variant="small" color={palette.textSecondary}>
          {`• ${formatHealthReason(reason)}`}
        </Text>
      ))}
    </View>
  )
}

// Thẻ một ngày có đánh giá khác hệ thống (EXPERT-FR-022), như thẻ của web: ngày, nhà, số lượt lệch và trạng thái hiện tại; từng lượt
// lệch; bốn chỉ số của ngày; lý do hiện tại; nút mở mức chỉ số của nhà — để người đặt mức thấy mức nào không khớp thực tế
export function DisagreementDayCard({ day, onOpenLevels }: DisagreementDayCardProps) {
  const palette = usePalette()
  const indicators = day.indicators ?? {}

  return (
    <Card accessibilityLabel={t('Ngày khác hệ thống {date} · {house}', { date: formatHealthDate(day.date), house: day.house_name })}>
      <View style={styles.header}>
        {/* Lime chỉ làm chữ trên nền Ink */}
        <View style={[styles.datePill, { backgroundColor: palette.inverse }]}>
          <Text variant="small" weight="bold" color={palette.primary}>
            {formatHealthDate(day.date)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="body" weight="semiBold" numberOfLines={1}>
            {day.house_name}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {t('{n} lượt khác hệ thống', { n: day.disagreements.length })}
          </Text>
        </View>
        <HealthStatusBadge status={day.current_status} />
      </View>

      {day.disagreements.map(item => (
        <DisagreementItemBlock key={`${item.at}-${item.assessor.role}`} item={item} />
      ))}

      <View style={[styles.section, { borderTopColor: palette.divider }]}>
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

      {day.current_reasons.length > 0 && (
        <View style={[styles.section, { borderTopColor: palette.divider }]}>
          <Text variant="small" weight="semiBold">
            {t('Lý do hiện tại của hệ thống')}
          </Text>
          {day.current_reasons.map((reason, index) => (
            <Text key={`${reason.code}-${reason.source ?? ''}-${index}`} variant="small" color={palette.textSecondary}>
              {`• ${formatHealthReason(reason)}`}
            </Text>
          ))}
        </View>
      )}

      {onOpenLevels && (
        <Button variant="link" label={t('Mức chỉ số của {house}', { house: day.house_name })} onPress={onOpenLevels} />
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  datePill: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: Radius.sm },
  item: { gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md },
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  compareSide: { flex: 1, gap: Spacing.xs, alignItems: 'flex-start' },
  section: { gap: Spacing.xs, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
})
