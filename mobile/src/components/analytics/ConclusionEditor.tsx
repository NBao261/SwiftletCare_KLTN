import { useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { BorderWidth, Radius, Spacing, Typography } from '@/constants/theme'
import { useUpdateConclusion } from '@/hooks/analytics/useUpdateConclusion'
import { usePalette } from '@/hooks/theme/usePalette'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'

// Kết luận tối đa 4000 ký tự (api-spec PUT /health-reports/{id}/conclusion)
const CONCLUSION_MAX_LENGTH = 4000
const CONCLUSION_INPUT_HEIGHT = 140

interface ConclusionEditorProps {
  reportId: string
  // Kết luận đang có (sửa) hoặc chuỗi rỗng (viết mới)
  initialText: string
  // Chỉ có khi sửa kết luận đã có: bỏ sửa, về chế độ xem
  onCancel?: () => void
  onSaved: () => void
}

// Ô viết / sửa kết luận ngay trong khung "Kết luận của chuyên gia" của báo cáo (EXPERT-FR-006), không mở popup riêng: chuyên gia
// đọc số liệu ngay phía trên rồi viết luôn
export function ConclusionEditor({ reportId, initialText, onCancel, onSaved }: ConclusionEditorProps) {
  const palette = usePalette()
  const queryClient = useQueryClient()
  const updateConclusion = useUpdateConclusion()
  const [text, setText] = useState(initialText)
  const trimmed = text.trim()

  const save = () =>
    updateConclusion.mutate(
      { reportId, text: trimmed },
      {
        onSuccess: () => {
          // Báo cáo đã có kết luận thì rời hàng việc chờ chuyên gia
          void queryClient.invalidateQueries({ queryKey: ['expert-activity'] })
          onSaved()
        },
      },
    )

  return (
    <View style={styles.editor}>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        maxLength={CONCLUSION_MAX_LENGTH}
        editable={!updateConclusion.isPending}
        placeholder={t('Kết luận và khuyến nghị cho kỳ này')}
        placeholderTextColor={palette.textSecondary}
        accessibilityLabel={t('Kết luận của chuyên gia')}
        textAlignVertical="top"
        style={[styles.input, { backgroundColor: palette.surface, borderColor: palette.border, color: palette.text }]}
      />
      <FormMessage
        message={
          updateConclusion.error
            ? getSettingsErrorMessage(updateConclusion.error, { 403: t('Chỉ chuyên gia đã viết kết luận này mới sửa được') })
            : null
        }
      />
      <View style={styles.actions}>
        {onCancel && (
          <Button label={t('Huỷ')} variant="link" size="sm" onPress={onCancel} disabled={updateConclusion.isPending} />
        )}
        <Button
          label={t('Lưu kết luận')}
          size="sm"
          onPress={save}
          disabled={trimmed === '' || trimmed === initialText.trim()}
          loading={updateConclusion.isPending}
          style={styles.save}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  editor: { gap: Spacing.sm },
  input: {
    ...Typography.body,
    height: CONCLUSION_INPUT_HEIGHT,
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing.sm },
  save: { flexGrow: 1 },
})
