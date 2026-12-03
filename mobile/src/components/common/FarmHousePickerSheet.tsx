import { useState } from 'react'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { OptionSheet } from '@/components/farm/OptionSheet'
import type { Farm } from '@/types'
import type { HouseChoice } from '@/utils/houseOrder.utils'
import { t } from '@/utils/i18n.utils'

// Danh sách cao cố định khoảng 4 nhà, farm nhiều nhà hơn thì cuộn: đổi chip farm không làm sheet nhảy cao thấp
const VISIBLE_ROWS = 4
// Giá trị "Tất cả" của chip farm và dòng nhà
const ALL = '__all__'

interface FarmHousePickerSheetProps {
  visible: boolean
  onClose: () => void
  farms: readonly Farm[]
  // Nhà của mọi farm, nhà ghim lên đầu trong farm (orderHousesByFarm)
  houseChoices: readonly HouseChoice[]
  // Farm, nhà đang xem; null là "Tất cả" (chỉ khi cho chọn tất cả)
  selectedFarmId: string | null
  selectedHouseId: string | null
  // Cho chọn "Tất cả trang trại" và "Tất cả nhà" của một farm (tab Cảnh báo); không bật thì phải chọn một nhà (Phân tích)
  allowsAll?: boolean
  // houseId null: mọi nhà của farm; farmId null: mọi farm
  onSelect: (farmId: string | null, houseId: string | null) => void
}

/** Bảng chọn nhà dùng chung của Phân tích và Cảnh báo: chip farm ở đầu (thuộc từ 2 farm; chỉ farm có nhà), nhà của farm đang chọn bên
 * dưới, nhà ghim lên đầu kèm "Đã ghim"; chạm một dòng là chọn và đóng. allowsAll thêm chip "Tất cả" (một dòng "Tất cả trang trại")
 * và dòng "Tất cả nhà" đầu danh sách nhà của farm */
export function FarmHousePickerSheet({
  visible,
  onClose,
  farms,
  houseChoices,
  selectedFarmId,
  selectedHouseId,
  allowsAll = false,
  onSelect,
}: FarmHousePickerSheetProps) {
  // Chip farm đang xem trong sheet; mỗi lần mở bắt đầu ở farm đang xem của màn — đặt lại ngay trong lúc dựng khi sheet vừa mở, không
  // qua effect (danh sách farm là mảng mới mỗi lần dựng, effect theo nó sẽ đặt lại chip liên tục)
  const initialFarmId = selectedFarmId ?? (allowsAll ? ALL : (farms[0]?._id ?? ALL))
  const [sheetFarmId, setSheetFarmId] = useState<string>(initialFarmId)
  const [wasVisible, setWasVisible] = useState(visible)
  if (visible !== wasVisible) {
    setWasVisible(visible)
    if (visible) setSheetFarmId(initialFarmId)
  }

  const farmIdsWithHouses = new Set(houseChoices.map(choice => choice.house.farm_id))
  const sheetFarms = farms.filter(farm => farmIdsWithHouses.has(farm._id))
  const hasFarmChips = sheetFarms.length > 1
  const farmOptions = [
    ...(allowsAll && hasFarmChips ? [{ id: ALL, label: t('Tất cả') }] : []),
    ...sheetFarms.map(farm => ({ id: farm._id, label: farm.name })),
  ]
  const sheetFarm = sheetFarms.find(farm => farm._id === sheetFarmId)

  const houseOptions =
    sheetFarmId === ALL
      ? [{ id: ALL, label: t('Tất cả trang trại'), caption: t('{count} trang trại', { count: sheetFarms.length }) }]
      : [
          ...(allowsAll ? [{ id: ALL, label: t('Tất cả nhà'), caption: sheetFarm?.name }] : []),
          ...houseChoices
            .filter(choice => choice.house.farm_id === sheetFarmId)
            .map(choice => ({
              id: choice.house._id,
              label: choice.house.name,
              caption: choice.isPinned ? t('Đã ghim') : undefined,
            })),
        ]
  // Dấu tích ở đúng dòng đang xem: "Tất cả trang trại", "Tất cả nhà" của farm đang xem, hoặc nhà đang xem
  const checkedId =
    sheetFarmId === ALL
      ? selectedFarmId === null
        ? ALL
        : undefined
      : (selectedHouseId ?? (selectedFarmId === sheetFarmId ? ALL : undefined))

  return (
    <OptionSheet
      visible={visible}
      title={t('Chọn nhà yến')}
      visibleRows={VISIBLE_ROWS}
      header={
        hasFarmChips ? (
          <ChoiceChips
            options={farmOptions}
            selectedId={sheetFarmId}
            onSelect={setSheetFarmId}
            placement="card"
            accessibilityLabel={t('Chọn trang trại')}
          />
        ) : undefined
      }
      options={houseOptions}
      selectedId={checkedId}
      onSelect={id => {
        onClose()
        if (sheetFarmId === ALL) onSelect(null, null)
        else onSelect(sheetFarmId, id === ALL ? null : id)
      }}
      onClose={onClose}
    />
  )
}
