import { StyleSheet, View } from 'react-native'
import { ChoiceChips, type ChoiceOption } from '@/components/analytics/ChoiceChips'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import { VERDICT_TABS, type VerdictFilter, type VerdictListFilter } from '@/utils/alertList.utils'
import { getAlertTypeLabel, getVerdictTabLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { getSeverityLevelLabel } from '@/utils/severity.utils'

interface VerdictFilterBarProps {
  scope: AlertsScope
  // Bộ lọc đang áp (useVerdictListData: đã bỏ loại / mức không phải của cảnh báo suy luận)
  filter: VerdictListFilter
  verdict: VerdictFilter
  // null: chưa có số
  pendingCount: number | null
  hasFilter: boolean
}

/** Đầu trang kiểm chứng của chuyên gia (user, 02/12/2026: gọn lại từ ba hàng chip): một hàng tab kết luận, số trên "Chờ quyết định";
 * loại, mức, khu vực nằm trong sheet Bộ lọc mở từ nút phễu trên thanh tiêu đề (VerdictFilterSheet). Đang lọc thì một dòng ghi bộ lọc
 * đang áp kèm "Xoá lọc" (giữ tab) */
export function VerdictFilterBar({ scope, filter, verdict, pendingCount, hasFilter }: VerdictFilterBarProps) {
  const palette = usePalette()
  const verdictOptions: ChoiceOption<VerdictFilter>[] = VERDICT_TABS.map(tab => ({
    id: tab,
    label: getVerdictTabLabel(tab),
    count: tab === 'pending' ? (pendingCount ?? undefined) : undefined,
  }))
  const zoneName = filter.zoneId ? scope.zoneChoices.find(zone => zone.id === filter.zoneId)?.label : undefined
  // Cùng thứ tự với sheet và web: Zone, loại, mức độ
  const filterText = [
    zoneName ?? null,
    filter.type ? getAlertTypeLabel(filter.type) : null,
    filter.level ? getSeverityLevelLabel(filter.level) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View style={styles.bar}>
      <ChoiceChips
        isFullBleed
        options={verdictOptions}
        selectedId={verdict}
        onSelect={scope.selectVerdict}
        accessibilityLabel={t('Kết luận')}
      />
      {hasFilter && (
        <View style={styles.filterRow}>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1} style={styles.flex}>
            {t('Đang lọc: {filters}', { filters: filterText })}
          </Text>
          <Button label={t('Xoá lọc')} variant="link" onPress={scope.clearSubFilters} />
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { gap: Spacing.sm },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
})
