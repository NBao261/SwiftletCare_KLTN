import { SlidersHorizontalIcon } from 'phosphor-react-native'
import { TechnicianNumberTuningView } from '@/components/farm/settings/TechnicianNumberTuningView'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import type { Zone } from '@/types'
import { getFuzzyTuningLabel } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { DEFAULT_FUZZY_TUNING, FUZZY_TUNING_RULES, type FuzzyNumberKey } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const FUZZY_KEYS = Object.keys(FUZZY_TUNING_RULES) as FuzzyNumberKey[]

interface TechnicianFuzzyTuningSectionProps {
  zone: Zone
  editor: SectionEditor
}

// Bản riêng của kỹ thuật viên, chỉ xem, thay FuzzyTuningSection (04/12/2026, review PR: mỗi role một màn riêng): mục "Hệ số mờ" của
// một zone (ENV-FR-021, ENV-FR-022) — 4 hệ số kèm giá trị mặc định, công tắc lọc nhiễu số đo. Chủ trại và chuyên gia sửa ở màn của họ
export function TechnicianFuzzyTuningSection({ zone, editor }: TechnicianFuzzyTuningSectionProps) {
  return (
    <TechnicianNumberTuningView
      id={getSettingsSectionId('fuzzy', zone._id)}
      icon={SlidersHorizontalIcon}
      title={t('Hệ số mờ')}
      subtitle={t('Lưu xong, cấu hình gửi xuống bộ điều khiển của Zone')}
      scopeLabel={zone.name}
      // Cùng câu chân mục mà kỹ thuật viên đã thấy trước khi tách bản riêng (giao diện không đổi)
      footerNote={t('Lưu xong áp dụng ngay cho khu vực')}
      keys={FUZZY_KEYS}
      rules={FUZZY_TUNING_RULES}
      values={zone.fuzzy_tuning}
      getLabel={getFuzzyTuningLabel}
      defaults={DEFAULT_FUZZY_TUNING}
      toggle={{
        label: getFuzzyTuningLabel('fuzzy_input_filter').label,
        caption: t('Làm mượt số đo để rơ-le ít bật tắt vì nhiễu'),
        value: zone.fuzzy_tuning?.fuzzy_input_filter,
      }}
      editor={editor}
    />
  )
}
