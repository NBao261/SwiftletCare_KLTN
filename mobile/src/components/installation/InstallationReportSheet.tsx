import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { PhotoCaptureField } from '@/components/common/PhotoCaptureField'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { InstallationPlanLine, InstallationProblem, InstallationReportInput, LocalPhoto } from '@/types'
import { getProblemLabel } from '@/utils/installationPlan.utils'
import { t } from '@/utils/i18n.utils'

const NOTE_MAX_LENGTH = 1000
const PROBLEMS: InstallationProblem[] = ['MISSING', 'DEFECTIVE']

interface InstallationReportSheetProps {
  line: InstallationPlanLine | null
  lineTitle: string
  isSubmitting: boolean
  error: string | null
  onSubmit: (input: InstallationReportInput) => void
  onClose: () => void
}

// Báo máy thiếu hay hỏng khi nhận (FARM-FR-018, OPS-FR-011): dòng chuyển sang chờ máy thay, Quản trị viên cấp máy khác. Máy hỏng cần
// một ảnh chụp tại chỗ (backend 422 nếu thiếu); báo thiếu không gửi ảnh
export function InstallationReportSheet({
  line,
  lineTitle,
  isSubmitting,
  error,
  onSubmit,
  onClose,
}: InstallationReportSheetProps) {
  const palette = usePalette()
  const [problem, setProblem] = useState<InstallationProblem>('MISSING')
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<LocalPhoto[]>([])
  const isPhotoMissing = problem === 'DEFECTIVE' && photos.length === 0

  const submit = () => {
    if (!line || isPhotoMissing) return
    const trimmed = note.trim()
    onSubmit({
      index: line.index,
      problem,
      ...(trimmed ? { note: trimmed } : {}),
      ...(problem === 'DEFECTIVE' && photos[0] ? { photo: photos[0] } : {}),
    })
  }

  return (
    <BottomSheet visible={line !== null} onClose={onClose}>
      <View style={styles.body}>
        <Text variant="heading" accessibilityRole="header">
          {t('Báo thiếu hay hỏng')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {lineTitle}
        </Text>
        <ChoiceChips
          options={PROBLEMS.map(item => ({ id: item, label: getProblemLabel(item) }))}
          selectedId={problem}
          onSelect={setProblem}
          accessibilityLabel={t('Vấn đề')}
        />
        {problem === 'DEFECTIVE' && (
          <View style={styles.field}>
            <Text variant="small" weight="semiBold">
              {t('Ảnh thiết bị hỏng')}
            </Text>
            <PhotoCaptureField photos={photos} onChange={setPhotos} maxPhotos={1} disabled={isSubmitting} />
          </View>
        )}
        <TextField
          label={t('Ghi chú')}
          showsTitle
          isOnSurface
          multiline
          value={note}
          onChangeText={setNote}
          maxLength={NOTE_MAX_LENGTH}
        />
        <Text variant="small" color={palette.textSecondary}>
          {t('Dòng này chuyển sang Chờ thiết bị thay; Quản trị viên cấp máy khác.')}
        </Text>
        <FormMessage message={isPhotoMissing ? t('Thiết bị hỏng khi nhận cần một ảnh.') : error} tone="error" />
        <Button label={t('Gửi báo cáo')} onPress={submit} disabled={isPhotoMissing} loading={isSubmitting} />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  body: { gap: Spacing.md },
  field: { gap: Spacing.sm },
})
