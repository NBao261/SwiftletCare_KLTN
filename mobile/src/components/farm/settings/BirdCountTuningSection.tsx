import { Alert as NativeAlert } from 'react-native'
import { ArrowCounterClockwiseIcon, BirdIcon } from 'phosphor-react-native'
import { NumberTuningSection } from '@/components/farm/settings/NumberTuningSection'
import { SectionPendingReviews } from '@/components/farm/settings/SectionPendingReviews'
import { useSectionPendingText } from '@/hooks/expert-activity/useSectionPendingText'
import { useParameterEditAccess } from '@/hooks/farm/useParameterEditAccess'
import { useResetBirdCountTuning } from '@/hooks/farm/useResetBirdCountTuning'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useUpdateBirdCountTuning } from '@/hooks/farm/useUpdateBirdCountTuning'
import type { BirdCountTuning, House } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getBirdCountTuningLabel } from '@/utils/label.utils'
import { getSettingsSectionId } from '@/utils/settingsSection.utils'
import { BIRD_COUNT_TUNING_RULES, DEFAULT_BIRD_COUNT_TUNING } from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const BIRD_COUNT_KEYS = Object.keys(BIRD_COUNT_TUNING_RULES) as (keyof BirdCountTuning)[]

interface BirdCountTuningSectionProps {
  house: House
  editor: SectionEditor
  onSaved: (message: string) => void
}

// Mục "Mức giảm tỷ lệ về tổ" của cả nhà (EXPERT-FR-008): giảm quá mức này so với kỳ trước thì báo LOW_RETURN_RATE. Chuyên gia và
// chủ trại sửa, ô góc dưới đưa về mặc định 20 %. Farm có chuyên gia thì chủ trại chỉ xem (BR-22, G-42)
export function BirdCountTuningSection({ house, editor, onSaved }: BirdCountTuningSectionProps) {
  const { canEdit, lockedNote } = useParameterEditAccess('editBirdCountTuning', house.farm_id)
  const pendingText = useSectionPendingText(house.farm_id)('return_rate_drop', { houseId: house._id })
  const updateBirdCountTuning = useUpdateBirdCountTuning()
  const resetBirdCountTuning = useResetBirdCountTuning()

  const confirmReset = () =>
    NativeAlert.alert(t('Khôi phục mức giảm mặc định?'), t('Mức giảm tỷ lệ về tổ của nhà sẽ về 20 % và áp dụng ngay.'), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Khôi phục'),
        style: 'destructive',
        onPress: () =>
          resetBirdCountTuning.mutate(house._id, {
            onSuccess: () => onSaved(t('Đã khôi phục mức giảm tỷ lệ về tổ mặc định')),
            onError: error => NativeAlert.alert(t('Không khôi phục được'), getSettingsErrorMessage(error)),
          }),
      },
    ])

  return (
    <NumberTuningSection
      id={getSettingsSectionId('bird-count')}
      icon={BirdIcon}
      title={t('Mức giảm tỷ lệ về tổ')}
      pendingText={pendingText}
      subtitle={t('Giảm quá mức này so với 7 ngày trước thì cảnh báo')}
      scopeLabel={t('Nhà')}
      footerNote={canEdit ? t('Áp dụng cho cả nhà') : (lockedNote ?? undefined)}
      footerTile={
        canEdit
          ? {
              icon: ArrowCounterClockwiseIcon,
              label: t('Khôi phục mặc định'),
              onPress: confirmReset,
              disabled: resetBirdCountTuning.isPending,
            }
          : undefined
      }
      keys={BIRD_COUNT_KEYS}
      rules={BIRD_COUNT_TUNING_RULES}
      values={house.bird_count_tuning}
      getLabel={getBirdCountTuningLabel}
      defaults={canEdit ? DEFAULT_BIRD_COUNT_TUNING : undefined}
      canEdit={canEdit}
      editor={editor}
      save={values => updateBirdCountTuning.mutateAsync({ houseId: house._id, tuning: values })}
      savedMessage={t('Đã lưu mức giảm tỷ lệ về tổ')}
      extra={
        <SectionPendingReviews
          farmId={house.farm_id}
          houseId={house._id}
          group="return_rate_drop"
          target={{ houseId: house._id }}
          onDone={onSaved}
        />
      }
      onSaved={onSaved}
    />
  )
}
