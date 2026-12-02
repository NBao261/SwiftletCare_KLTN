import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Button } from '@/components/ui/button'
import { CHIP_LABEL_MAX_LENGTH } from '@/components/ui/choice-chip'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertType } from '@/types'
import { FILTERABLE_ALERT_TYPES, isInferredAlert, VERDICT_FILTERS, type VerdictFilter } from '@/utils/alertList.utils'
import { getAlertTypeLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { truncateText } from '@/utils/name.utils'

// Giá trị "Tất cả" trong hàng chip / bảng chọn
const ALL = '__all__'

function getVerdictLabel(verdict: VerdictFilter): string {
  if (verdict === 'any') return t('Mọi cảnh báo suy luận')
  if (verdict === 'pending') return t('Chờ quyết định')
  if (verdict === 'confirmed') return t('Đã xác nhận đúng')
  return t('Đã bác bỏ')
}

type OpenSheet = 'zone' | 'type' | 'verdict' | null

interface AlertFilterChipsProps {
  scope: AlertsScope
}

// Bộ lọc phụ của tab Cảnh báo (đặc tả §2.4) cho chủ trại và kỹ thuật viên: ba chip Tầng ▾ · Loại ▾ · Phán quyết ▾ mở bảng chọn;
// mặc định là tất cả; đang lọc thì có "Xoá lọc". Chuyên gia dùng trang kiểm chứng (VerdictFilterBar)
export function AlertFilterChips({ scope }: AlertFilterChipsProps) {
  const palette = usePalette()
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null)
  const zoneName = scope.zoneId ? scope.zones.find(zone => zone._id === scope.zoneId)?.name : undefined
  const hasFilter = Boolean(scope.zoneId || scope.type || scope.verdict || scope.severity)
  // Chỉ lọc tầng khi đang xem một nhà có từ 2 tầng
  const hasZoneFilter = Boolean(scope.house) && scope.zones.length > 1
  // Đang lọc loại không suy luận thì không có gì để phán quyết (resolveVerdictFilter)
  const hasVerdictFilter = !scope.type || isInferredAlert({ type: scope.type })

  const chips: { id: Exclude<OpenSheet, null>; label: string; isActive: boolean; isVisible: boolean }[] = [
    { id: 'zone', label: zoneName ?? t('Tất cả khu vực'), isActive: Boolean(scope.zoneId), isVisible: hasZoneFilter },
    { id: 'type', label: scope.type ? getAlertTypeLabel(scope.type) : t('Loại'), isActive: Boolean(scope.type), isVisible: true },
    {
      id: 'verdict',
      label: scope.verdict ? getVerdictLabel(scope.verdict) : t('Phán quyết'),
      isActive: Boolean(scope.verdict),
      isVisible: hasVerdictFilter,
    },
  ]

  return (
    <>
      {/* Tràn tới mép màn hình như các hàng chip khác của tab */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fullBleed} contentContainerStyle={styles.row}>
        {chips
          .filter(chip => chip.isVisible)
          .map(chip => (
            <Pressable
              key={chip.id}
              onPress={() => setOpenSheet(chip.id)}
              style={[styles.chip, { backgroundColor: chip.isActive ? palette.inverse : palette.surface }]}
              accessibilityRole="button"
              accessibilityLabel={chip.label}
            >
              <Text variant="body" weight="semiBold" color={chip.isActive ? palette.onInverse : palette.text} numberOfLines={1}>
                {truncateText(chip.label, CHIP_LABEL_MAX_LENGTH)}
              </Text>
              <CaretDownIcon size={14} color={chip.isActive ? palette.onInverse : palette.text} weight="bold" />
            </Pressable>
          ))}
        {hasFilter && <Button label={t('Xoá lọc')} variant="link" onPress={scope.clearFilters} />}
      </ScrollView>

      <OptionSheet
        visible={openSheet === 'zone'}
        title={t('Chọn khu vực')}
        options={[{ id: ALL, label: t('Tất cả khu vực') }, ...scope.zones.map(zone => ({ id: zone._id, label: zone.name }))]}
        selectedId={scope.zoneId ?? ALL}
        onSelect={id => {
          setOpenSheet(null)
          scope.selectZone(id === ALL ? null : id)
        }}
        onClose={() => setOpenSheet(null)}
      />
      <OptionSheet
        visible={openSheet === 'type'}
        title={t('Loại cảnh báo')}
        options={[
          { id: ALL, label: t('Tất cả loại') },
          ...FILTERABLE_ALERT_TYPES.map(type => ({ id: type, label: getAlertTypeLabel(type) })),
        ]}
        selectedId={scope.type ?? ALL}
        onSelect={id => {
          setOpenSheet(null)
          scope.selectType(id === ALL ? null : (id as AlertType))
        }}
        onClose={() => setOpenSheet(null)}
      />
      <OptionSheet
        visible={openSheet === 'verdict'}
        title={t('Phán quyết (cảnh báo suy luận)')}
        options={[
          { id: ALL, label: t('Tất cả') },
          ...VERDICT_FILTERS.map(verdict => ({ id: verdict, label: getVerdictLabel(verdict) })),
        ]}
        selectedId={scope.verdict ?? ALL}
        onSelect={id => {
          setOpenSheet(null)
          scope.selectVerdict(id === ALL ? null : (id as VerdictFilter))
        }}
        onClose={() => setOpenSheet(null)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: Spacing.lg, gap: Spacing.sm, alignItems: 'center' },
  fullBleed: { marginHorizontal: -Spacing.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
})
