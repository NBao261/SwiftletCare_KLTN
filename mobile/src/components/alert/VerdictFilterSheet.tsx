import { StyleSheet, View } from 'react-native'
import { FilterListSheet, type FilterListField } from '@/components/common/FilterListSheet'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { useVerdictFilterCounts } from '@/hooks/alert/useVerdictFilterCounts'
import { useVerdictStats } from '@/hooks/alert/useVerdictStats'
import { usePalette } from '@/hooks/theme/usePalette'
import {
  FILTERABLE_ALERT_TYPES,
  INFERRED_ALERT_TYPES,
  shouldClearTypeForVerdict,
  summarizeVerdictRates,
  type VerdictFilter,
  type VerdictListFilter,
} from '@/utils/alertList.utils'
import { getAlertTypeLabel, getVerdictTabLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { getSeverityLevelLabel, SEVERITY_LEVELS } from '@/utils/severity.utils'

// Giá trị "Tất cả" của mọi danh sách chọn
const ALL = '__all__'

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

/** Bộ lọc phụ của trang kiểm chứng (chuyên gia), mở từ nút phễu trên thanh tiêu đề — bảng hai bước dùng chung như màn Cảnh báo của chủ
 * trại và kỹ thuật viên (user, 05/12/2026): Zone (mọi phạm vi, như "Tất cả Zone" của web), loại cảnh báo (tab theo kết luận chỉ loại suy
 * luận), mức độ — mỗi lựa chọn loại và mức ghi số cảnh báo của nó (06/12/2026); cuối bảng là tỷ lệ xác nhận đúng theo loại của phạm vi đang xem (GET /alerts/verdict-stats, như web) */
export function VerdictFilterSheet({ visible, onClose, scope, filter, verdict, hasFilter }: VerdictFilterSheetProps) {
  const palette = usePalette()
  // Tỷ lệ: Zone đang lọc, không thì farm (đang xem một nhà thì farm của nhà đó — backend chưa tính theo nhà), mọi farm khi chưa chọn
  const statsQuery = useVerdictStats(scope.farmId, filter.zoneId ?? undefined, scope.farmId === null)
  const rates = summarizeVerdictRates(statsQuery.data ?? [])
  const types = verdict === 'any' ? FILTERABLE_ALERT_TYPES : INFERRED_ALERT_TYPES
  // Số cảnh báo của từng loại, từng mức (user, 06/12/2026); chỉ đếm khi bảng đang mở
  const { typeCounts, levelCounts } = useVerdictFilterCounts({ filter, verdict, types, enabled: visible })
  const zoneName = filter.zoneId ? scope.zoneChoices.find(zone => zone.id === filter.zoneId)?.label : undefined

  const isConclusionFiltered = verdict === 'confirmed' || verdict === 'rejected'
  const fields: FilterListField[] = [
    // Kết luận (user, 05/12/2026): Đã xác nhận / Đã bác bỏ không còn là tab, chọn ở đây; "Tất cả" về tab Tất cả
    {
      key: 'verdict',
      title: t('Kết luận'),
      value: isConclusionFiltered ? getVerdictTabLabel(verdict) : t('Tất cả'),
      isActive: isConclusionFiltered,
      options: [
        { id: ALL, label: t('Tất cả') },
        { id: 'confirmed', label: getVerdictTabLabel('confirmed') },
        { id: 'rejected', label: getVerdictTabLabel('rejected') },
      ],
      selectedId: isConclusionFiltered ? verdict : ALL,
      onSelect: (id: string) => {
        const next: VerdictFilter = id === 'confirmed' || id === 'rejected' ? id : 'any'
        // Kết luận chỉ có ở cảnh báo suy luận: đang lọc một loại thiết bị thì bỏ loại đó, để danh sách đổi theo kết luận vừa chọn
        if (shouldClearTypeForVerdict(scope.type, next)) scope.selectType(null)
        scope.selectVerdict(next)
      },
    },
    // Một nhà chỉ một tầng thì không có gì để lọc
    ...(scope.zoneChoices.length > 1
      ? [
          {
            key: 'zone',
            title: t('Zone'),
            value: zoneName ?? t('Tất cả khu vực'),
            isActive: Boolean(filter.zoneId),
            options: [{ id: ALL, label: t('Tất cả khu vực') }, ...scope.zoneChoices],
            selectedId: filter.zoneId ?? ALL,
            onSelect: (id: string) => scope.selectZone(id === ALL ? null : id),
          },
        ]
      : []),
    {
      key: 'type',
      title: t('Loại cảnh báo'),
      value: filter.type ? getAlertTypeLabel(filter.type) : t('Tất cả loại'),
      isActive: Boolean(filter.type),
      options: [
        { id: ALL, label: t('Tất cả loại'), value: typeCounts ? String(typeCounts.all) : undefined },
        ...types.map(type => ({
          id: type,
          label: getAlertTypeLabel(type),
          value: typeCounts ? String(typeCounts.byType.get(type) ?? 0) : undefined,
        })),
      ],
      selectedId: filter.type ?? ALL,
      onSelect: id => scope.selectType(id === ALL ? null : (types.find(type => type === id) ?? null)),
    },
    {
      key: 'level',
      title: t('Mức độ'),
      value: filter.level ? getSeverityLevelLabel(filter.level) : t('Tất cả'),
      isActive: Boolean(filter.level),
      options: [
        { id: ALL, label: t('Tất cả'), value: levelCounts ? String(levelCounts.all) : undefined },
        ...SEVERITY_LEVELS.map(level => ({
          id: level,
          label: getSeverityLevelLabel(level),
          value: levelCounts ? String(levelCounts.byLevel.get(level) ?? 0) : undefined,
        })),
      ],
      selectedId: filter.level ?? ALL,
      // toggleSeverity bật / tắt một mức: "Tất cả" tắt mức đang lọc, mức khác thì bật mức đó
      onSelect: id => {
        if (id === ALL) {
          if (filter.level) scope.toggleSeverity(filter.level)
          return
        }
        const level = SEVERITY_LEVELS.find(item => item === id)
        if (level && level !== filter.level) scope.toggleSeverity(level)
      },
    },
  ]

  return (
    <FilterListSheet
      visible={visible}
      onClose={onClose}
      fields={fields}
      hasFilter={hasFilter || isConclusionFiltered}
      onClear={() => {
        scope.clearSubFilters()
        if (isConclusionFiltered) scope.selectVerdict('any')
      }}
      footer={
        rates.length > 0 ? (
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
        ) : undefined
      }
    />
  )
}

const styles = StyleSheet.create({
  group: { gap: Spacing.sm },
  rateRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
})
