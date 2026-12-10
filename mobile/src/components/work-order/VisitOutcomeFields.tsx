import { StyleSheet, TextInput, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { BorderWidth, Radius, Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { VisitOutcome } from '@/types'
import { t } from '@/utils/i18n.utils'
import { formatRuleRange } from '@/utils/settingsValidation.utils'
import {
  PART_MAX_LENGTH,
  TRIED_NOTE_MAX_LENGTH,
  getFalseAlertGroupLabel,
  getProposalParameterLabel,
  getProposalRules,
  type FalseAlertGroup,
  type OutcomeForm,
} from '@/utils/visitOutcome.utils'

const NOTE_INPUT_HEIGHT = 96
const REPLACED_YES = 'yes'
const REPLACED_NO = 'no'

interface VisitOutcomeFieldsProps {
  outcome: VisitOutcome
  group: FalseAlertGroup | null
  form: OutcomeForm
  onChange: (form: OutcomeForm) => void
}

// Các ô riêng của từng kết cục lần tới nhà (OPS-FR-010), như web: báo động giả — số đo tại chỗ và giá trị đề xuất theo nhóm tham
// số của loại cảnh báo; thiết bị hỏng — bộ phận hỏng và đã thay tại chỗ chưa; chưa xử lý được — những gì đã thử. Đã xử lý xong
// không có ô riêng
export function VisitOutcomeFields({ outcome, group, form, onChange }: VisitOutcomeFieldsProps) {
  const palette = usePalette()
  const inputStyle = [styles.input, { backgroundColor: palette.surfaceStrong, borderColor: palette.border, color: palette.text }]

  if (outcome === 'FALSE_ALERT' && group) {
    const rules = getProposalRules(group)
    return (
      <View style={styles.fields}>
        <TextField
          label={t('Số đo tại chỗ')}
          helperText={t('Số đo bằng máy cầm tay khi cảnh báo đang báo.')}
          value={form.measuredValue}
          onChangeText={measuredValue => onChange({ ...form, measuredValue })}
          keyboardType="decimal-pad"
          showsTitle
          isOnSurface
        />
        <View style={styles.fields}>
          <Text variant="small" weight="semiBold" color={palette.textSecondary}>
            {`${t('Giá trị đề xuất')} · ${getFalseAlertGroupLabel(group)}`}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {t('Sửa ít nhất một tham số. Chuyên gia hoặc chủ trại quyết định có áp dụng không.')}
          </Text>
          {Object.keys(rules).map(key => {
            const { label, unit } = getProposalParameterLabel(group, key)
            return (
              <TextField
                key={key}
                label={label}
                helperText={t('Khoảng {range}{unit}', { range: formatRuleRange(rules[key]), unit })}
                value={form.proposed[key] ?? ''}
                onChangeText={text => onChange({ ...form, proposed: { ...form.proposed, [key]: text } })}
                keyboardType="decimal-pad"
                showsTitle
                isOnSurface
              />
            )
          })}
        </View>
      </View>
    )
  }

  if (outcome === 'DEVICE_DAMAGED') {
    return (
      <View style={styles.fields}>
        <TextField
          label={t('Bộ phận hỏng')}
          placeholder={t('VD: Cảm biến độ ẩm, rơ le bơm')}
          value={form.part}
          onChangeText={part => onChange({ ...form, part })}
          maxLength={PART_MAX_LENGTH}
          showsTitle
          isOnSurface
        />
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Đã thay tại chỗ chưa?')}
        </Text>
        <ChoiceChips
          options={[
            { id: REPLACED_YES, label: t('Đã thay tại chỗ') },
            { id: REPLACED_NO, label: t('Chưa thay, cần thiết bị từ kho') },
          ]}
          selectedId={form.replacedOnSite === null ? null : form.replacedOnSite ? REPLACED_YES : REPLACED_NO}
          onSelect={id => onChange({ ...form, replacedOnSite: id === REPLACED_YES })}
          placement="card"
          accessibilityLabel={t('Đã thay tại chỗ chưa?')}
        />
        {form.replacedOnSite === false && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Phiếu chuyển Chờ thiết bị thay; Quản trị viên được báo để cấp máy, bạn quét nhãn nhận máy ở chi tiết phiếu.')}
          </Text>
        )}
      </View>
    )
  }

  if (outcome === 'NOT_RESOLVED') {
    return (
      <View style={styles.fields}>
        <TextInput
          value={form.triedNote}
          onChangeText={triedNote => onChange({ ...form, triedNote })}
          multiline
          maxLength={TRIED_NOTE_MAX_LENGTH}
          placeholder={t('Những gì đã thử, VD: đã khởi động lại Bộ điều khiển, kiểm dây nguồn, chưa hết lỗi')}
          placeholderTextColor={palette.textSecondary}
          accessibilityLabel={t('Những gì đã thử')}
          textAlignVertical="top"
          style={inputStyle}
        />
        <Text variant="small" color={palette.textSecondary}>
          {t('Phiếu vẫn ở Đang làm; chủ trại được báo ngay.')}
        </Text>
      </View>
    )
  }

  return null
}

const styles = StyleSheet.create({
  fields: { gap: Spacing.sm },
  input: {
    ...Typography.body,
    height: NOTE_INPUT_HEIGHT,
    borderWidth: BorderWidth.regular,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
})
