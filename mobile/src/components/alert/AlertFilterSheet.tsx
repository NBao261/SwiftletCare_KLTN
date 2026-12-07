import { FilterListSheet, type FilterListField } from '@/components/common/FilterListSheet'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { FILTERABLE_ALERT_TYPES, isInferredAlert, type VerdictFilter } from '@/utils/alertList.utils'
import { getAlertTypeLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

const VERDICTS: readonly VerdictFilter[] = ['pending', 'confirmed', 'rejected']
const VERDICT_LABELS: Record<VerdictFilter, string> = {
  pending: 'Chờ phán quyết',
  confirmed: 'Đã xác nhận đúng',
  rejected: 'Đã bác bỏ',
  any: 'Tất cả',
}

// Giá trị "Tất cả" của mọi danh sách chọn
const ALL = '__all__'

// Số bộ lọc đang bật, ghi trên nút phễu ở thanh tiêu đề: phạm vi, loại, phán quyết (trạng thái ở thanh tab) (mức nằm ngay trên màn)
export function countAlertFilters(scope: AlertsScope, showsFarm: boolean): number {
  return [
    showsFarm && scope.farmId !== null && scope.hasMultipleFarms,
    scope.house !== null,
    scope.zoneId !== null,
    scope.type !== null,
    scope.verdict !== null,
  ].filter(Boolean).length
}

interface AlertFilterSheetProps {
  visible: boolean
  onClose: () => void
  scope: AlertsScope
  // Chủ trại lọc theo trang trại; kỹ thuật viên chỉ có nhà được giao nên không có dòng Trang trại
  showsFarm: boolean
}

/** Bộ lọc của màn Cảnh báo (chủ trại, kỹ thuật viên — user 05/12/2026), mở từ nút phễu trên thanh tiêu đề, bảng hai bước dùng chung
 * (FilterListSheet): Trang trại · Nhà yến · Khu vực (khi đã chọn nhà) · Loại cảnh báo · Phán quyết. Trạng thái chọn ở thanh tab,
 * mức độ ở dải mức trên màn (06/12/2026: Đã xử lý · Đã bác bỏ · Tất cả lên thanh tab) */
export function AlertFilterSheet({ visible, onClose, scope, showsFarm }: AlertFilterSheetProps) {
  const houseFarmIdById = new Map(scope.houseChoices.map(choice => [choice.house._id, choice.house.farm_id]))
  const hasVerdictFilter = !scope.type || isInferredAlert({ type: scope.type })
  const zoneName = scope.zoneChoices.find(zone => zone.id === scope.zoneId)?.label
  // Nhà chọn được: chủ trại đang lọc một trang trại thì chỉ nhà của trang trại đó
  const houseChoices = scope.houseChoices.filter(
    choice => !showsFarm || scope.farmId === null || choice.house.farm_id === scope.farmId,
  )

  const fields: FilterListField[] = [
    ...(showsFarm && scope.hasMultipleFarms
      ? [
          {
            key: 'farm',
            title: t('Trang trại'),
            value: scope.farm?.name ?? t('Tất cả trang trại'),
            isActive: scope.farmId !== null,
            options: [
              { id: ALL, label: t('Tất cả trang trại') },
              ...scope.farms.map(farm => ({ id: farm._id, label: farm.name })),
            ],
            selectedId: scope.farmId ?? ALL,
            onSelect: (id: string) => scope.selectFarm(id === ALL ? null : id),
          },
        ]
      : []),
    ...(houseChoices.length > 0
      ? [
          {
            key: 'house',
            title: t('Nhà yến'),
            value: scope.house?.name ?? t('Tất cả nhà'),
            isActive: scope.house !== null,
            options: [
              { id: ALL, label: t('Tất cả nhà') },
              ...houseChoices.map(choice => ({
                id: choice.house._id,
                label: choice.house.name,
                caption: scope.hasMultipleFarms && (!showsFarm || scope.farmId === null) ? choice.farmName : undefined,
              })),
            ],
            selectedId: scope.house?._id ?? ALL,
            // Chọn nhà ở trang trại khác trang trại đang lọc thì đổi luôn trang trại
            onSelect: (id: string) =>
              id === ALL
                ? scope.selectPlace(showsFarm ? scope.farmId : null, null)
                : scope.selectPlace(houseFarmIdById.get(id) ?? null, id),
          },
        ]
      : []),
    ...(scope.house && scope.zoneChoices.length > 0
      ? [
          {
            key: 'zone',
            title: t('Khu vực'),
            value: zoneName ?? t('Tất cả khu vực'),
            isActive: scope.zoneId !== null,
            options: [{ id: ALL, label: t('Tất cả khu vực') }, ...scope.zoneChoices],
            selectedId: scope.zoneId ?? ALL,
            onSelect: (id: string) => scope.selectZone(id === ALL ? null : id),
          },
        ]
      : []),
    {
      key: 'type',
      title: t('Loại cảnh báo'),
      value: scope.type ? getAlertTypeLabel(scope.type) : t('Tất cả loại'),
      isActive: scope.type !== null,
      options: [
        { id: ALL, label: t('Tất cả loại') },
        ...FILTERABLE_ALERT_TYPES.map(type => ({ id: type, label: getAlertTypeLabel(type) })),
      ],
      selectedId: scope.type ?? ALL,
      onSelect: id => scope.selectType(id === ALL ? null : (FILTERABLE_ALERT_TYPES.find(type => type === id) ?? null)),
    },
    ...(hasVerdictFilter
      ? [
          {
            key: 'verdict',
            title: t('Phán quyết (cảnh báo suy luận)'),
            value: scope.verdict && scope.verdict !== 'any' ? t(VERDICT_LABELS[scope.verdict]) : t('Tất cả'),
            isActive: scope.verdict !== null,
            options: [
              { id: ALL, label: t('Tất cả') },
              ...VERDICTS.map(verdict => ({ id: verdict, label: t(VERDICT_LABELS[verdict]) })),
            ],
            selectedId: scope.verdict ?? ALL,
            onSelect: (id: string) => scope.selectVerdict(id === ALL ? null : (VERDICTS.find(verdict => verdict === id) ?? null)),
          },
        ]
      : []),
  ]

  return (
    <FilterListSheet
      visible={visible}
      onClose={onClose}
      fields={fields}
      hasFilter={countAlertFilters(scope, showsFarm) > 0 || scope.severity !== null}
      onClear={scope.clearAll}
    />
  )
}
