import { Pressable, ScrollView, StyleSheet } from 'react-native'
import { PlusIcon } from 'phosphor-react-native'
import { CHIP_LABEL_MAX_LENGTH } from '@/components/ui/choice-chip'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Zone } from '@/types'
import { t } from '@/utils/i18n.utils'
import { truncateText } from '@/utils/name.utils'

interface TechnicianZoneSettingsTabsProps {
  zones: Zone[]
  selectedZoneId: string | null
  onSelect: (zoneId: string) => void
  // Có quyền tạo zone thì có thẻ "+ Thêm khu vực" cuối hàng
  onAdd?: () => void
}

// Bản riêng của kỹ thuật viên, chép từ ZoneSettingsTabs (04/12/2026, review PR: mỗi role một màn riêng): sửa khối của chủ trại
// không đổi màn kỹ thuật viên, và ngược lại
// Hàng tab tầng của trang cài đặt (cùng kiểu tab tầng ở chi tiết nhà): luôn hiện, kể cả nhà một tầng, để có chỗ thêm tầng
export function TechnicianZoneSettingsTabs({ zones, selectedZoneId, onSelect, onAdd }: TechnicianZoneSettingsTabsProps) {
  const palette = usePalette()

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {zones.map(zone => {
        const isSelected = zone._id === selectedZoneId
        return (
          <Pressable
            key={zone._id}
            onPress={() => onSelect(zone._id)}
            style={[styles.tab, { backgroundColor: isSelected ? palette.inverse : palette.surface }]}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={zone.name}
          >
            <Text variant="body" weight="semiBold" color={isSelected ? palette.onInverse : palette.text} numberOfLines={1}>
              {truncateText(zone.name, CHIP_LABEL_MAX_LENGTH)}
            </Text>
          </Pressable>
        )
      })}
      {onAdd && (
        <Pressable
          onPress={onAdd}
          style={[styles.tab, styles.addTab, { borderColor: palette.text }]}
          accessibilityRole="button"
          accessibilityLabel={t('Thêm khu vực')}
        >
          <PlusIcon size={16} color={palette.text} weight="bold" />
          <Text variant="body" weight="semiBold">
            {t('Thêm khu vực')}
          </Text>
        </Pressable>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.sm },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  addTab: { borderWidth: BorderWidth.strong, borderStyle: 'dashed' },
})
