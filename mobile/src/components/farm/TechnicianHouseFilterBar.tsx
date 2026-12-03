import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarms } from '@/hooks/farm/useFarms'
import { t } from '@/utils/i18n.utils'

// Dòng "Tất cả nhà" trong bảng chọn; id không trùng id Mongo của nhà nào
const ALL_HOUSES_ID = 'all-houses'

interface TechnicianHouseFilterBarProps {
  // null: mọi nhà được giao
  houseId: string | null
  onSelectHouse: (houseId: string | null) => void
}

/** Hàng lọc Nhà của kỹ thuật viên (user, 03/12/2026): một ô gồm mọi nhà được giao của mọi farm (tên farm ghi dưới khi được giao ở từ
 * 2 farm), không có ô Trang trại vì thợ nghĩ theo nhà; đang lọc một nhà thì có nút ✕ về mọi nhà. Dùng ở tab Công việc (phiếu công
 * việc, bảo trì định kỳ) */
export function TechnicianHouseFilterBar({ houseId, onSelectHouse }: TechnicianHouseFilterBarProps) {
  const farms = useFarms().data?.data ?? []
  const houses = useAllHouses().houses
  const farmNameById = new Map(farms.map(farm => [farm._id, farm.name]))
  const house = houses.find(item => item._id === houseId) ?? null

  return (
    <ScopeFilterBar
      onClear={house ? () => onSelectHouse(null) : undefined}
      fields={[
        {
          key: 'house',
          label: t('Nhà'),
          value: house?.name ?? t('Tất cả nhà'),
          sheetTitle: t('Chọn nhà yến'),
          options: [
            { id: ALL_HOUSES_ID, label: t('Tất cả nhà') },
            ...houses.map(item => ({
              id: item._id,
              label: item.name,
              caption: farms.length > 1 ? farmNameById.get(item.farm_id) : undefined,
            })),
          ],
          selectedId: house?._id ?? ALL_HOUSES_ID,
          onSelect: id => onSelectHouse(id === ALL_HOUSES_ID ? null : id),
          disabled: houses.length === 0,
        },
      ]}
    />
  )
}
