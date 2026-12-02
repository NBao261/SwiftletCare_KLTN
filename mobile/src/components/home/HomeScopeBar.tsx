import { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { FilterChip } from '@/components/common/FilterChip'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Spacing } from '@/constants/theme'
import type { Farm, House } from '@/types'
import { t } from '@/utils/i18n.utils'

type OpenSheet = 'farm' | 'house' | null

interface HomeScopeBarProps {
  farms: Farm[]
  farm: Farm
  onSelectFarm: (farmId: string) => void
  houses: House[]
  // Farm chưa có nhà thì null: nút Nhà không hiện
  house: House | null
  onSelectHouse: (houseId: string) => void
}

// Hàng lọc Trang trại ▾ · Nhà ▾ của Trang chủ: phạm vi của tab Sức khoẻ và báo cáo và tab Thu hoạch, như bộ lọc phạm vi của web
export function HomeScopeBar({ farms, farm, onSelectFarm, houses, house, onSelectHouse }: HomeScopeBarProps) {
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null)

  return (
    <>
      {/* Tràn tới mép màn hình như các hàng chip khác của trang */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fullBleed} contentContainerStyle={styles.row}>
        <FilterChip
          label={farm.name}
          onPress={() => setOpenSheet('farm')}
          accessibilityLabel={t('{farm}, bấm để đổi trang trại', { farm: farm.name })}
        />
        {house && (
          <FilterChip
            label={house.name}
            onPress={() => setOpenSheet('house')}
            accessibilityLabel={t('{house}, bấm để đổi nhà', { house: house.name })}
          />
        )}
      </ScrollView>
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
        options={houses.map(item => ({ id: item._id, label: item.name }))}
        selectedId={house?._id}
        onSelect={houseId => {
          setOpenSheet(null)
          onSelectHouse(houseId)
        }}
        onClose={() => setOpenSheet(null)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  fullBleed: { marginHorizontal: -Spacing.lg },
  row: { paddingHorizontal: Spacing.lg, gap: Spacing.sm },
})
