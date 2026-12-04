import { ThermometerIcon } from 'phosphor-react-native'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsTable, type SettingsTableColumn, type SettingsTableRow } from '@/components/farm/settings/SettingsTable'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import type { Thresholds, Zone } from '@/types'
import { getMetricLabel, getMetricUnit } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { formatStoredNumber } from '@/utils/settingsValidation.utils'
import type { ThresholdMetric } from '@/utils/threshold.utils'
import { t } from '@/utils/i18n.utils'

// 5 dòng của bảng: nhiệt độ, độ ẩm có mức thấp và cao; ánh sáng, NH3, CO2 chỉ có mức cao (C-2)
const THRESHOLD_ROWS: { metric: ThresholdMetric; minKey?: keyof Thresholds; maxKey: keyof Thresholds }[] = [
  { metric: 'temperature', minKey: 'temp_min', maxKey: 'temp_max' },
  { metric: 'humidity', minKey: 'humidity_min', maxKey: 'humidity_max' },
  { metric: 'light', maxKey: 'light_max' },
  { metric: 'nh3', maxKey: 'nh3_max' },
  { metric: 'co2', maxKey: 'co2_max' },
]

interface TechnicianThresholdSectionProps {
  zone: Zone
  editor: SectionEditor
}

// Tên chỉ số kèm đơn vị: "Nhiệt độ (°C)"
function getRowLabel(metric: ThresholdMetric): string {
  return `${getMetricLabel(metric)} (${getMetricUnit(metric).trim()})`
}

function getColumns(): SettingsTableColumn[] {
  return [
    { label: t('Chỉ số'), flex: 2 },
    { label: t('Thấp'), align: 'right' },
    { label: t('Cao'), align: 'right' },
  ]
}

// Bản riêng của kỹ thuật viên, chỉ xem, thay ThresholdSection (04/12/2026, review PR: mỗi role một màn riêng): mục "Ngưỡng môi
// trường" của một zone (ENV-FR-006). Kỹ thuật viên chỉ đọc ngưỡng (Report 3 §2.4); chủ trại và chuyên gia sửa, đặt lại mặc định ở
// màn của họ
export function TechnicianThresholdSection({ zone, editor }: TechnicianThresholdSectionProps) {
  const id = getSettingsSectionId('thresholds', zone._id)

  const rows: SettingsTableRow[] = THRESHOLD_ROWS.map(({ metric, minKey, maxKey }) => {
    const label = getRowLabel(metric)
    const minText = minKey ? formatStoredNumber(zone.thresholds[minKey]) : null
    const maxText = formatStoredNumber(zone.thresholds[maxKey])
    return {
      id: metric,
      cells: [{ text: label }, minText === null ? null : { text: minText }, { text: maxText }],
      accessibilityLabel: minText
        ? t('{metric}: từ {min} đến {max}', { metric: label, min: minText, max: maxText })
        : t('{metric}: cảnh báo khi trên {max}', { metric: label, max: maxText }),
    }
  })

  return (
    <SettingsSection
      icon={ThermometerIcon}
      title={t('Ngưỡng môi trường')}
      subtitle={t('Vượt mức thì cảnh báo và tự bật phun sương, quạt')}
      scopeLabel={zone.name}
      isExpanded={editor.isExpanded(id)}
      onToggle={() => editor.toggle(id)}
      isEditing={false}
    >
      <SettingsTable columns={getColumns()} rows={rows} />
    </SettingsSection>
  )
}
