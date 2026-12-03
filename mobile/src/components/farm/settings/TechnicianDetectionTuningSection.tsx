import { WaveformIcon } from 'phosphor-react-native'
import { TechnicianNumberTuningView } from '@/components/farm/settings/TechnicianNumberTuningView'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import type { DetectionTuning, Zone } from '@/types'
import { getDetectionTuningLabel } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { DETECTION_TUNING_RULES } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const DETECTION_KEYS = Object.keys(DETECTION_TUNING_RULES) as (keyof DetectionTuning)[]

interface TechnicianDetectionTuningSectionProps {
  zone: Zone
  editor: SectionEditor
}

// Bản riêng của kỹ thuật viên, chỉ xem, thay DetectionTuningSection (04/12/2026, review PR: mỗi role một màn riêng): mục "Tham số
// phát hiện" của một zone (EXPERT-FR-008). Chuyên gia và chủ trại sửa, khôi phục mặc định ở màn của họ
export function TechnicianDetectionTuningSection({ zone, editor }: TechnicianDetectionTuningSectionProps) {
  return (
    <TechnicianNumberTuningView
      id={getSettingsSectionId('detection', zone._id)}
      icon={WaveformIcon}
      title={t('Tham số phát hiện')}
      subtitle={t('Khi nào báo tiếng ồn lạ, phun sương không hiệu quả, loa hỏng')}
      scopeLabel={zone.name}
      keys={DETECTION_KEYS}
      rules={DETECTION_TUNING_RULES}
      values={zone.detection_tuning}
      getLabel={getDetectionTuningLabel}
      editor={editor}
    />
  )
}
