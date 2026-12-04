import { BirdIcon } from 'phosphor-react-native'
import { TechnicianNumberTuningView } from '@/components/farm/settings/TechnicianNumberTuningView'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import type { BirdCountTuning, House } from '@/types'
import { getBirdCountTuningLabel } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { BIRD_COUNT_TUNING_RULES } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const BIRD_COUNT_KEYS = Object.keys(BIRD_COUNT_TUNING_RULES) as (keyof BirdCountTuning)[]

interface TechnicianBirdCountTuningSectionProps {
  house: House
  editor: SectionEditor
}

// Bản riêng của kỹ thuật viên, chỉ xem, thay BirdCountTuningSection (04/12/2026, review PR: mỗi role một màn riêng): mục "Mức giảm tỷ
// lệ về tổ" của cả nhà (EXPERT-FR-008) — giảm quá mức này so với kỳ trước thì báo LOW_RETURN_RATE. Chuyên gia và chủ trại sửa
export function TechnicianBirdCountTuningSection({ house, editor }: TechnicianBirdCountTuningSectionProps) {
  return (
    <TechnicianNumberTuningView
      id={getSettingsSectionId('bird-count')}
      icon={BirdIcon}
      title={t('Mức giảm tỷ lệ về tổ')}
      subtitle={t('Giảm quá mức này so với 7 ngày trước thì cảnh báo')}
      scopeLabel={t('Nhà')}
      keys={BIRD_COUNT_KEYS}
      rules={BIRD_COUNT_TUNING_RULES}
      values={house.bird_count_tuning}
      getLabel={getBirdCountTuningLabel}
      editor={editor}
    />
  )
}
