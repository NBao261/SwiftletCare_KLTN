import { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { FilterChip } from '@/components/common/FilterChip'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { Spacing } from '@/constants/theme'
import type { Zone } from '@/types'
import { t } from '@/utils/i18n.utils'

interface HouseZoneFilterBarProps {
  zones: Zone[]
  // Nhà chưa có khu vực thì null: nút Zone không hiện
  zone: Zone | null
  // Zone đang có cảnh báo hiệu lực: chấm cam trên nút Zone và dòng "Có cảnh báo" trong bảng chọn
  alertZoneIds: Set<string>
  onSelectZone: (zoneId: string) => void
  // Mở/đóng bảng chọn: màn tạm dừng camera khi có bảng phủ lên
  onSheetVisibleChange?: (isVisible: boolean) => void
}

// Hàng lọc dưới thanh trên của màn nhà: chọn khu vực của nhà (không đổi nhà ở đây — user, 05/12/2026); cảm biến và thiết bị bên dưới
// theo khu vực đã chọn
export function HouseZoneFilterBar({ zones, zone, alertZoneIds, onSelectZone, onSheetVisibleChange }: HouseZoneFilterBarProps) {
  const [isSheetOpen, setSheetOpenState] = useState(false)
  const setSheetOpen = (isVisible: boolean) => {
    setSheetOpenState(isVisible)
    onSheetVisibleChange?.(isVisible)
  }
  const hasZoneAlert = zones.some(item => alertZoneIds.has(item._id))

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {zone && (
          <FilterChip
            label={zone.name}
            hasAlert={hasZoneAlert}
            onPress={() => setSheetOpen(true)}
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
        visible={isSheetOpen}
        title={t('Chọn khu vực')}
        options={zones.map(item => ({
          id: item._id,
          label: item.name,
          caption: alertZoneIds.has(item._id) ? t('Có cảnh báo') : undefined,
        }))}
        selectedId={zone?._id}
        onSelect={zoneId => {
          setSheetOpen(false)
          onSelectZone(zoneId)
        }}
        onClose={() => setSheetOpen(false)}
      />
    </>
  )
}

const styles = StyleSheet.create({
  row: { gap: Spacing.sm },
})
