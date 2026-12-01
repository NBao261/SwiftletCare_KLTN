import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { CHIP_LABEL_MAX_LENGTH } from '@/components/ui/choice-chip'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House, Zone } from '@/types'
import { t } from '@/utils/i18n.utils'
import { truncateText } from '@/utils/name.utils'

const DOT_SIZE = 6

type OpenSheet = 'house' | 'zone' | null

interface HouseZoneFilterBarProps {
  houses: House[]
  house: House
  onSelectHouse: (houseId: string) => void
  zones: Zone[]
  // Nhà chưa có khu vực thì null: nút Zone không hiện
  zone: Zone | null
  // Zone đang có cảnh báo hiệu lực: chấm cam trên nút Zone và dòng "Có cảnh báo" trong bảng chọn
  alertZoneIds: Set<string>
  onSelectZone: (zoneId: string) => void
  // Mở/đóng bảng chọn: màn tạm dừng camera khi có bảng phủ lên
  onSheetVisibleChange?: (isVisible: boolean) => void
}

interface FilterChipProps {
  label: string
  accessibilityLabel: string
  onPress: () => void
  hasAlert?: boolean
}

// Một nút lọc bo tròn như hàng lọc của tab Cảnh báo: tên đang chọn và ▾; bấm mở bảng chọn (kể cả khi chỉ có một lựa chọn)
function FilterChip({ label, accessibilityLabel, onPress, hasAlert = false }: FilterChipProps) {
  const palette = usePalette()
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, { backgroundColor: palette.surface }]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Text variant="body" weight="semiBold" numberOfLines={1}>
        {truncateText(label, CHIP_LABEL_MAX_LENGTH)}
      </Text>
      {hasAlert && <View style={[styles.dot, { backgroundColor: palette.alert }]} />}
      <CaretDownIcon size={14} color={palette.text} weight="bold" />
    </Pressable>
  )
}

// Hàng lọc dưới thanh trên của màn nhà: chọn nhà yến của farm, rồi khu vực của nhà; cảm biến và thiết bị bên dưới theo khu vực đã chọn
export function HouseZoneFilterBar({
  houses,
  house,
  onSelectHouse,
  zones,
  zone,
  alertZoneIds,
  onSelectZone,
  onSheetVisibleChange,
}: HouseZoneFilterBarProps) {
  const [openSheet, setOpenSheetState] = useState<OpenSheet>(null)
  const setOpenSheet = (next: OpenSheet) => {
    setOpenSheetState(next)
    onSheetVisibleChange?.(next !== null)
  }
  const hasZoneAlert = zones.some(item => alertZoneIds.has(item._id))

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <FilterChip
          label={house.name}
          onPress={() => setOpenSheet('house')}
          accessibilityLabel={t('{house}, bấm để đổi nhà', { house: house.name })}
        />
        {zone && (
          <FilterChip
            label={zone.name}
            hasAlert={hasZoneAlert}
            onPress={() => setOpenSheet('zone')}
            accessibilityLabel={[
              t('{zone}, bấm để đổi khu vực', { zone: zone.name }),
              hasZoneAlert ? t('có khu vực đang có cảnh báo') : '',
            ]
              .filter(Boolean)
              .join(', ')}
          />
        )}
      </ScrollView>

      <OptionSheet
        visible={openSheet === 'house'}
        title={t('Chọn nhà yến')}
        options={houses.map(item => ({ id: item._id, label: item.name }))}
        selectedId={house._id}
        onSelect={houseId => {
          setOpenSheet(null)
          onSelectHouse(houseId)
        }}
        onClose={() => setOpenSheet(null)}
      />
      <OptionSheet
        visible={openSheet === 'zone'}
        title={t('Chọn khu vực')}
        options={zones.map(item => ({
          id: item._id,
          label: item.name,
          caption: alertZoneIds.has(item._id) ? t('Có cảnh báo') : undefined,
        }))}
        selectedId={zone?._id}
        onSelect={zoneId => {
          setOpenSheet(null)
          onSelectZone(zoneId)
        }}
        onClose={() => setOpenSheet(null)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
