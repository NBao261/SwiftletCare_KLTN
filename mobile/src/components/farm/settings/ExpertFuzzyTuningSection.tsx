import { SlidersHorizontalIcon } from 'phosphor-react-native'
import { SuggestionCard } from '@/components/analytics/SuggestionCard'
import { NumberTuningSection } from '@/components/farm/settings/NumberTuningSection'
import { SectionPendingReviews } from '@/components/farm/settings/SectionPendingReviews'
import { useSectionPendingText } from '@/hooks/expert-activity/useSectionPendingText'
import { useFarms } from '@/hooks/farm/useFarms'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useUpdateFuzzyTuning } from '@/hooks/farm/useUpdateFuzzyTuning'
import { useAuthStore } from '@/stores/authStore'
import type { Zone } from '@/types'
import { getFuzzyTuningLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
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

// Mục "Hệ số bộ điều khiển fuzzy" của một zone (ENV-FR-021, ENV-FR-022): chuyên gia sửa,
// backend gửi xuống controller của zone ngay, không cần nạp lại firmware. Như thẻ Hệ số mờ của web: có giá trị mặc định để so và gợi ý
// hệ số học từ dữ liệu của khu vực (ANALYTICS-FR-010) ngay trong mục
export function ExpertFuzzyTuningSection({ zone, farmId, editor, onSaved }: FuzzyTuningSectionProps) {
  const user = useAuthStore(state => state.user)
  const updateFuzzyTuning = useUpdateFuzzyTuning()
  const farm = useFarms().data?.data.find(item => item._id === farmId) ?? null
  const pendingText = useSectionPendingText(farmId)('fuzzy', { zoneId: zone._id })

  return (
    <NumberTuningSection
      id={getSettingsSectionId('fuzzy', zone._id)}
      icon={SlidersHorizontalIcon}
      title={t('Tự điều khiển phun sương và quạt')}
      pendingText={pendingText}
      subtitle={t('Cách phun sương và quạt phản ứng quanh ngưỡng')}
      scopeLabel={zone.name}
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
      canEdit={canPerform(user, 'editFuzzyTuning')}
      editor={editor}
      save={(values, inputFilter) =>
        updateFuzzyTuning.mutateAsync({ zoneId: zone._id, tuning: { ...values, fuzzy_input_filter: inputFilter } })
      }
      savedMessage={t('Đã lưu cài đặt phun sương và quạt')}
      extra={
        <>
          <SectionPendingReviews
            farmId={farmId}
            houseId={zone.house_id}
            group="fuzzy"
            target={{ zoneId: zone._id }}
            onDone={onSaved}
          />
          <SuggestionCard zoneId={zone._id} zoneName={zone.name} farm={farm} isEmbedded />
        </>
      }
      onSaved={onSaved}
    />
  )
}
