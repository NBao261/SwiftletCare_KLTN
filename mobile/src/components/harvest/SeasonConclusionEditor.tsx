import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { useConcludeHarvestCycle } from '@/hooks/harvest/useConcludeHarvestCycle'
import type { HarvestCycle } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'

// Kết luận và khuyến nghị mùa sau tối đa 2000 ký tự mỗi ô (api-spec PUT /harvests/cycles/{id}/conclusion)
const SEASON_TEXT_MAX_LENGTH = 2000

interface SeasonConclusionEditorProps {
  cycleId: string
  // Kết luận đang có (sửa) hoặc null (viết mới)
  initial: HarvestCycle['conclusion']
  // Chỉ có khi sửa kết luận đã có: bỏ sửa, về chế độ xem
  onCancel?: () => void
  onSaved: () => void
}

// Ô viết / sửa kết luận mùa vụ ngay trong thẻ chu kỳ (EXPERT-FR-020): chuyên gia đọc sản lượng, so sánh và sức khỏe của kỳ ngay
// phía trên rồi viết luôn, như kết luận báo cáo
export function SeasonConclusionEditor({ cycleId, initial, onCancel, onSaved }: SeasonConclusionEditorProps) {
  const conclude = useConcludeHarvestCycle()
  const [text, setText] = useState(initial?.text ?? '')
  const [recommendations, setRecommendations] = useState(initial?.recommendations ?? '')
  const trimmedText = text.trim()
  const isUnchanged =
    trimmedText === (initial?.text ?? '').trim() && recommendations.trim() === (initial?.recommendations ?? '').trim()

  const save = () =>
    conclude.mutate({ cycleId, text: trimmedText, recommendations: recommendations.trim() }, { onSuccess: onSaved })

  return (
    <View style={styles.editor}>
      <TextField
        isOnSurface
        showsTitle
        label={t('Kết luận mùa vụ')}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={SEASON_TEXT_MAX_LENGTH}
        editable={!conclude.isPending}
        autoCapitalize="sentences"
        autoCorrect
      />
      <TextField
        isOnSurface
        showsTitle
        label={t('Khuyến nghị mùa sau (không bắt buộc)')}
        value={recommendations}
        onChangeText={setRecommendations}
        multiline
        maxLength={SEASON_TEXT_MAX_LENGTH}
        editable={!conclude.isPending}
        autoCapitalize="sentences"
        autoCorrect
      />
      <FormMessage
        message={conclude.error ? getSettingsErrorMessage(conclude.error, { 409: t('Chu kỳ chưa đóng, chưa viết kết luận được') }) : null}
      />
      <View style={styles.actions}>
        {onCancel && <Button label={t('Huỷ')} variant="link" size="sm" onPress={onCancel} disabled={conclude.isPending} />}
        <Button
          label={t('Lưu kết luận')}
          size="sm"
          onPress={save}
          disabled={trimmedText === '' || isUnchanged}
          loading={conclude.isPending}
          style={styles.save}
        />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  editor: { gap: Spacing.sm },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing.sm },
  save: { flexGrow: 1 },
})
