import { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { FilterChip } from '@/components/common/FilterChip'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Spacing } from '@/constants/theme'
import type { House, Zone } from '@/types'
import { t } from '@/utils/i18n.utils'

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
})
