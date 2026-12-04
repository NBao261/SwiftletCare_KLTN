import { ScopeFilterBar } from '@/components/common/ScopeFilterBar'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { t } from '@/utils/i18n.utils'

// Giá trị "Tất cả" trong bảng chọn nhà, khu vực
const ALL = '__all__'

interface TechnicianAlertScopeBarProps {
  scope: AlertsScope
}

/** Hàng lọc tab Cảnh báo của kỹ thuật viên (user, 03/12/2026): không có ô Trang trại vì thợ nghĩ theo nhà được giao — ô Nhà gồm mọi
 * nhà được giao của mọi farm (tên farm ghi dưới khi được giao ở từ 2 farm), ô Khu vực chọn được cả khi chưa chọn nhà ("Nhà › Tầng"),
 * nút ✕ bỏ cả nhà, khu vực lẫn mức, loại, phán quyết. Màn Cảnh báo dùng chung với chủ trại, chỉ hàng lọc này riêng */
export function TechnicianAlertScopeBar({ scope }: TechnicianAlertScopeBarProps) {
  const hasScopeFilter = Boolean(scope.house || scope.zoneId || scope.severity || scope.type || scope.verdict)
  const houseFarmIdById = new Map(scope.houseChoices.map(choice => [choice.house._id, choice.house.farm_id]))

  return (
    <ScopeFilterBar
      onClear={hasScopeFilter ? scope.clearAll : undefined}
      fields={[
        {
          key: 'house',
          label: t('Nhà'),
          value: scope.house?.name ?? t('Tất cả nhà'),
          sheetTitle: t('Chọn nhà yến'),
          options: [
            { id: ALL, label: t('Tất cả nhà') },
            ...scope.houseChoices.map(choice => ({
              id: choice.house._id,
              label: choice.house.name,
              caption: scope.hasMultipleFarms ? choice.farmName : undefined,
            })),
          ],
          selectedId: scope.house?._id ?? ALL,
          // Nhà ở farm khác farm đang lọc: đổi luôn farm theo nhà
          onSelect: id => (id === ALL ? scope.selectPlace(null, null) : scope.selectPlace(houseFarmIdById.get(id) ?? null, id)),
          disabled: scope.houseChoices.length === 0,
        },
        {
          key: 'zone',
          label: t('Khu vực'),
          value: scope.zoneChoices.find(zone => zone.id === scope.zoneId)?.label ?? t('Tất cả'),
          sheetTitle: t('Chọn khu vực'),
          options: [{ id: ALL, label: t('Tất cả khu vực') }, ...scope.zoneChoices],
          selectedId: scope.zoneId ?? ALL,
          onSelect: id => scope.selectZone(id === ALL ? null : id),
          disabled: scope.zoneChoices.length === 0,
        },
      ]}
    />
  )
}
