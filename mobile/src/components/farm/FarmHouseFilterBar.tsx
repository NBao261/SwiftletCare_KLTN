import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Farm, House } from '@/types'
import { t } from '@/utils/i18n.utils'

// Mỗi ô cao tối thiểu 56: nhãn nhỏ + tên, đủ vùng chạm 44 (MOBILE_GUIDE 3.7)
const FIELD_MIN_HEIGHT = 56

type OpenSheet = 'farm' | 'house' | null

// Dòng "Tất cả nhà" trong bảng chọn nhà; id không trùng id Mongo của nhà nào
const ALL_HOUSES_ID = 'all-houses'

interface FarmHouseFilterBarProps {
  farms: Farm[]
  farm: Farm
  onSelectFarm: (farmId: string) => void
  houses: House[]
  // null: farm chưa có nhà (ô Nhà ghi chưa có nhà, không bấm được), hoặc đang xem tất cả nhà khi có allHouses
  house: House | null
  onSelectHouse: (houseId: string) => void
  // Cho chọn "Tất cả nhà" (màn Phiếu công việc lọc theo trang trại, nhà là tuỳ chọn như web)
  allHouses?: { label: string; onSelect: () => void }
}

interface ScopeFieldProps {
  label: string
  value: string
  onPress?: () => void
  accessibilityLabel: string
}

// Một ô của hàng lọc: nhãn nhỏ xám ở trên, tên đang chọn đậm ở dưới, ▾ bên phải
function ScopeField({ label, value, onPress, accessibilityLabel }: ScopeFieldProps) {
  const palette = usePalette()

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={styles.field}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <View style={styles.fieldTexts}>
        <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="body" weight="semiBold" numberOfLines={1}>
          {value}
        </Text>
      </View>
      {onPress && <CaretDownIcon size={14} color={palette.text} weight="bold" />}
    </Pressable>
  )
}

// Hàng lọc Trang trại ▾ · Nhà ▾ dưới tiêu đề màn Sức khoẻ và báo cáo, màn Thu hoạch (phạm vi lấy từ useFarmHouseScope), màn Phiếu công
// việc (thêm "Tất cả nhà"), như bộ lọc phạm vi của web: một khung trắng chia đôi bằng nhau, mỗi ô có nhãn và tên đang chọn, để khác
// hẳn hàng tab và chip lọc bên dưới
export function FarmHouseFilterBar({ farms, farm, onSelectFarm, houses, house, onSelectHouse, allHouses }: FarmHouseFilterBarProps) {
  const palette = usePalette()
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null)
  const canPickHouse = houses.length > 0 && (house !== null || allHouses !== undefined)
  const houseText = house ? house.name : allHouses && houses.length > 0 ? allHouses.label : t('Chưa có nhà')

  return (
    <>
      <View style={[styles.bar, { backgroundColor: palette.surface }]}>
        <ScopeField
          label={t('Trang trại đang xem')}
          value={farm.name}
          onPress={() => setOpenSheet('farm')}
          accessibilityLabel={t('{farm}, bấm để đổi trang trại', { farm: farm.name })}
        />
        <View style={[styles.divider, { backgroundColor: palette.divider }]} />
        <ScopeField
          label={t('Nhà đang xem')}
          value={houseText}
          onPress={canPickHouse ? () => setOpenSheet('house') : undefined}
          accessibilityLabel={canPickHouse ? t('{house}, bấm để đổi nhà', { house: houseText }) : houseText}
        />
      </View>
      <OptionSheet
        visible={openSheet === 'farm'}
        title={t('Chọn trang trại')}
        options={farms.map(item => ({ id: item._id, label: item.name }))}
        selectedId={farm._id}
        onSelect={farmId => {
          setOpenSheet(null)
          onSelectFarm(farmId)
        }}
        onClose={() => setOpenSheet(null)}
      />
      <OptionSheet
        visible={openSheet === 'house'}
        title={t('Chọn nhà yến')}
        options={[
          ...(allHouses ? [{ id: ALL_HOUSES_ID, label: allHouses.label }] : []),
          ...houses.map(item => ({ id: item._id, label: item.name })),
        ]}
        selectedId={house?._id ?? (allHouses ? ALL_HOUSES_ID : undefined)}
        onSelect={houseId => {
          setOpenSheet(null)
          if (houseId === ALL_HOUSES_ID) allHouses?.onSelect()
          else onSelectHouse(houseId)
        }}
        onClose={() => setOpenSheet(null)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'stretch', borderRadius: Radius.lg, overflow: 'hidden' },
  field: {
    flex: 1,
    minHeight: FIELD_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  fieldTexts: { flex: 1, minWidth: 0 },
  divider: { width: BorderWidth.hairline, marginVertical: Spacing.md },
})
