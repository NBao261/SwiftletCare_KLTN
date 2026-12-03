import { SlidersHorizontalIcon } from 'phosphor-react-native'
import { NumberTuningSection } from '@/components/farm/settings/NumberTuningSection'
import { useExpertReviewNote } from '@/hooks/farm/useExpertReviewNote'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useUpdateFuzzyTuning } from '@/hooks/farm/useUpdateFuzzyTuning'
import { useAuthStore } from '@/stores/authStore'
import type { Zone } from '@/types'
import { getFuzzyTuningLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { getSettingsSectionId, joinFooterNotes, withExpertReviewMessage } from '@/utils/settingsSection.utils'
import { DEFAULT_FUZZY_TUNING, FUZZY_TUNING_RULES, type FuzzyNumberKey } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const FUZZY_KEYS = Object.keys(FUZZY_TUNING_RULES) as FuzzyNumberKey[]

interface FuzzyTuningSectionProps {
  zone: Zone
  // Farm của nhà chứa zone, để biết farm có chuyên gia không (BR-22)
  farmId: string
  editor: SectionEditor
  onSaved: (message: string) => void
}

// Mục "Hệ số mờ" của một zone (ENV-FR-021, ENV-FR-022), cùng tên và nội dung với thẻ Hệ số mờ của trang Tham số điều khiển trên web:
// 4 hệ số kèm giá trị mặc định, công tắc lọc nhiễu số đo. Chủ trại và chuyên gia sửa, backend gửi xuống bộ điều khiển của zone ngay,
// không cần nạp lại firmware
export function FuzzyTuningSection({ zone, farmId, editor, onSaved }: FuzzyTuningSectionProps) {
  const user = useAuthStore(state => state.user)
  const updateFuzzyTuning = useUpdateFuzzyTuning()
  const reviewNote = useExpertReviewNote(farmId)

  return (
    <NumberTuningSection
      id={getSettingsSectionId('fuzzy', zone._id)}
      icon={SlidersHorizontalIcon}
      title={t('Hệ số mờ')}
      subtitle={t('Lưu xong, cấu hình gửi xuống bộ điều khiển của Zone')}
      scopeLabel={zone.name}
      footerNote={joinFooterNotes(t('Lưu xong áp dụng ngay cho khu vực'), reviewNote)}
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
      canEdit={canPerform(user, 'editFuzzyTuning')}
      editor={editor}
      save={(values, inputFilter) =>
        updateFuzzyTuning.mutateAsync({ zoneId: zone._id, tuning: { ...values, fuzzy_input_filter: inputFilter } })
      }
      savedMessage={t('Đã lưu hệ số mờ')}
      onSaved={message => onSaved(withExpertReviewMessage(message, reviewNote))}
    />
  )
}
