import { useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing, Typography } from '@/constants/theme'
import { useSetAlertVerdict } from '@/hooks/alert/useSetAlertVerdict'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertVerdictResult } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getAlertStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

const NOTE_INPUT_HEIGHT = 96
// Ghi chú phán quyết tối đa 1000 ký tự (api-spec PUT /alerts/{id}/verdict)
const NOTE_MAX_LENGTH = 1000

interface VerdictSheetProps {
  alertId: string
  // null: sheet đóng
  result: AlertVerdictResult | null
  // Ghi chú của kết luận đang có (cùng kết luận), để sửa thay vì gõ lại
  initialNote?: string
  // Đổi bác bỏ sang đúng: trạng thái cảnh báo sẽ trở về; null thì không có câu báo
  restoreStatus?: 'ACTIVE' | 'ACKNOWLEDGED' | null
  onClose: () => void
  // needsVisit: vừa yêu cầu thợ tới nhà (đã mở phiếu công việc)
  onDone: (needsVisit: boolean) => void
}

// Chuyên gia xác nhận đúng hoặc bác bỏ cảnh báo suy luận (EXPERT-FR-003). Bác bỏ bắt buộc ghi lý do (đặc tả §3.3) —
// backend không bắt nên app chặn; đổi phán quyết được bất cứ lúc nào. Xác nhận đúng có thể kèm "Cần thợ tới nhà": backend mở
// phiếu công việc sửa chữa cho cảnh báo (BR-39)
export function VerdictSheet({ alertId, result, initialNote = '', restoreStatus = null, onClose, onDone }: VerdictSheetProps) {
  const palette = usePalette()
  const setVerdict = useSetAlertVerdict()
  const [note, setNote] = useState(initialNote)
  const [needsVisit, setNeedsVisit] = useState(false)
  const isReject = result === 'REJECTED'
  const isNoteMissing = isReject && note.trim() === ''

  const save = () => {
    if (!result || isNoteMissing) return
    const visit = !isReject && needsVisit
    setVerdict.mutate({ alertId, result, note: note.trim() || undefined, needsVisit: visit }, { onSuccess: () => onDone(visit) })
  }

  return (
    <BottomSheet visible={result !== null} onClose={onClose}>
      <Text variant="heading">{isReject ? t('Bác bỏ cảnh báo') : t('Xác nhận cảnh báo đúng')}</Text>
      {restoreStatus && (
        <Text variant="small" weight="semiBold">
          {t('Xác nhận đúng sẽ đưa cảnh báo về trạng thái "{status}" và báo lại cho chủ trại.', {
            status: getAlertStatusLabel(restoreStatus),
          })}
        </Text>
      )}
      {/* Ghi chú chuyên môn như form kết luận của web: nhãn bên trái, bên phải số ký tự hoặc câu bắt buộc khi bác bỏ mà chưa ghi */}
      <View style={styles.noteHeader}>
        <Text variant="body" weight="semiBold" style={styles.flex}>
          {t('Ghi chú chuyên môn')}
        </Text>
        {isNoteMissing ? (
          <Text variant="small" weight="semiBold" color={palette.alert}>
            {t('Bắt buộc nhập lý do bác bỏ')}
          </Text>
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {t('{count}/{max} ký tự', { count: note.length, max: NOTE_MAX_LENGTH })}
          </Text>
        )}
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={NOTE_MAX_LENGTH}
        placeholder={
          isReject
            ? t('Nhập rõ lý do vì sao đây là báo động giả (bắt buộc)...')
            : t('Nhập nhận xét kỹ thuật, bằng chứng thêm hoặc hướng xử lý...')
        }
        placeholderTextColor={palette.textSecondary}
        accessibilityLabel={t('Ghi chú chuyên môn')}
        textAlignVertical="top"
        style={[styles.input, { backgroundColor: palette.surfaceStrong, borderColor: palette.border, color: palette.text }]}
      />
      {!isReject && (
        <View style={styles.visitRow}>
          <View style={styles.visitTexts}>
            <Text variant="body" weight="semiBold">
              {t('Cần thợ tới nhà')}
            </Text>
            <Text variant="small" color={palette.textSecondary}>
              {t('Mở phiếu công việc cho kỹ thuật viên của nhà')}
            </Text>
          </View>
          <Switch
            value={needsVisit}
            onValueChange={setNeedsVisit}
            disabled={setVerdict.isPending}
            accessibilityLabel={t('Cần thợ tới nhà')}
          />
        </View>
      )}
      <FormMessage message={setVerdict.error ? getSettingsErrorMessage(setVerdict.error) : null} />
      <Button
        label={isReject ? t('Bác bỏ') : t('Xác nhận')}
        onPress={save}
        disabled={isNoteMissing}
        loading={setVerdict.isPending}
      />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  noteHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  flex: { flex: 1 },
  visitRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  visitTexts: { flex: 1, gap: Spacing.xs },
  input: {
    ...Typography.body,
    height: NOTE_INPUT_HEIGHT,
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
})
