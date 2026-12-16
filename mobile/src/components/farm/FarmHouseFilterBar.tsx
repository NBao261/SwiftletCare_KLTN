import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import type { Farm, House } from '@/types'
import { t } from '@/utils/i18n.utils'

// Dòng "Tất cả nhà" trong bảng chọn nhà; id không trùng id Mongo của nhà nào
const ALL_HOUSES_ID = 'all-houses'
// Dòng "Tất cả trang trại" trong bảng chọn trang trại; id không trùng id Mongo của farm nào
const ALL_FARMS_ID = 'all-farms'
// Dòng "Tất cả khu vực" trong bảng chọn khu vực; id không trùng id Mongo của zone nào
const ALL_ZONES_ID = 'all-zones'

export interface FarmHouseFilterBarProps {
  farms: Farm[]
  // null: đang xem tất cả trang trại (chỉ khi có allFarms)
  farm: Farm | null
  onSelectFarm: (farmId: string) => void
  houses: House[]
  // null: farm chưa có nhà (ô Nhà ghi chưa có nhà, không bấm được), hoặc đang xem tất cả nhà khi có allHouses
  house: House | null
  onSelectHouse: (houseId: string) => void
  // Cho chọn "Tất cả nhà" (màn Phiếu công việc lọc theo trang trại, nhà là tuỳ chọn như web)
  allHouses?: { label: string; onSelect: () => void }
  // Cho chọn "Tất cả trang trại" (màn Phiếu công việc, Bảo trì định kỳ mở từ ô Trang chủ); đang xem tất cả trang trại thì ô Nhà ghi
  // "Tất cả nhà" và không bấm được, chọn một farm trước rồi mới chọn nhà
  allFarms?: { label: string; onSelect: () => void }
  // Có thì thêm ô Khu vực khi đang xem một nhà (màn Thiết bị, như bộ lọc Farm › Nhà › Zone của web); zoneId null = tất cả khu vực
  zoneFilter?: {
    zones: readonly { _id: string; name: string }[]
    zoneId: string | null
    onSelectZone: (zoneId: string | null) => void
  }
}

// Hàng lọc Trang trại ▾ · Nhà ▾ dưới tiêu đề màn Sức khoẻ và báo cáo, màn Thu hoạch (phạm vi lấy từ useFarmHouseScope), màn Phiếu công
// việc, Bảo trì định kỳ, Khuyến nghị (thêm "Tất cả nhà"), như bộ lọc phạm vi của web: hai ô bằng nhau của ScopeFilterBar
export function FarmHouseFilterBar({
  farms,
  farm,
  onSelectFarm,
  houses,
  house,
  onSelectHouse,
  allHouses,
  allFarms,
  zoneFilter,
}: FarmHouseFilterBarProps) {
  const isAllFarms = farm === null
  const zone = zoneFilter?.zones.find(item => item._id === zoneFilter.zoneId) ?? null
  const canPickHouse = !isAllFarms && houses.length > 0 && (house !== null || allHouses !== undefined)
  const houseText = isAllFarms
    ? t('Tất cả nhà')
    : house
      ? house.name
      : allHouses && houses.length > 0
        ? allHouses.label
        : t('Chưa có nhà')

  return (
    <ScopeFilterBar
      fields={[
        {
          key: 'farm',
          label: t('Trang trại đang xem'),
          value: farm?.name ?? allFarms?.label ?? t('Tất cả trang trại'),
          sheetTitle: t('Chọn trang trại'),
          options: [
            ...(allFarms ? [{ id: ALL_FARMS_ID, label: allFarms.label }] : []),
            ...farms.map(item => ({ id: item._id, label: item.name })),
          ],
          selectedId: farm?._id ?? ALL_FARMS_ID,
          onSelect: farmId => {
            if (farmId === ALL_FARMS_ID) allFarms?.onSelect()
            else onSelectFarm(farmId)
          },
        },
        {
          key: 'house',
          label: t('Nhà đang xem'),
          value: houseText,
          sheetTitle: t('Chọn nhà yến'),
          options: [
            ...(allHouses ? [{ id: ALL_HOUSES_ID, label: allHouses.label }] : []),
            ...houses.map(item => ({ id: item._id, label: item.name })),
          ],
          selectedId: house?._id ?? (allHouses ? ALL_HOUSES_ID : undefined),
          onSelect: houseId => {
            if (houseId === ALL_HOUSES_ID) allHouses?.onSelect()
            else onSelectHouse(houseId)
          },
          disabled: !canPickHouse,
        },
        ...(zoneFilter && house
          ? [
              {
                key: 'zone',
                label: t('Khu vực đang xem'),
                value: zone?.name ?? t('Tất cả khu vực'),
                sheetTitle: t('Chọn khu vực'),
                options: [
                  { id: ALL_ZONES_ID, label: t('Tất cả khu vực') },
                  ...zoneFilter.zones.map(item => ({ id: item._id, label: item.name })),
                ],
                selectedId: zone?._id ?? ALL_ZONES_ID,
                onSelect: (zoneId: string) => zoneFilter.onSelectZone(zoneId === ALL_ZONES_ID ? null : zoneId),
                disabled: zoneFilter.zones.length === 0,
              },
            ]
          : []),
      ]}
    />
  )
}
