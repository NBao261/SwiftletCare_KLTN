import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RecommendationIndicator } from '@/types'
import { t } from '@/utils/i18n.utils'
import { getFuzzyTuningLabel, getRecommendationIndicatorLabel, getThresholdKeyLabel, RECOMMENDATION_INDICATORS } from '@/utils/label.utils'
import { THRESHOLD_KEYS, FUZZY_KEYS } from '@/utils/profile.utils'
import {
  getRuleParameterRule,
  RULE_NAME_MAX_LENGTH,
  RULE_SOURCE_MAX_LENGTH,
  RULE_TITLE_MAX_LENGTH,
  RULE_VALUE_LIMITS,
  validateRuleDraft,
  type RuleDraft,
} from '@/utils/recommendation.utils'
import { formatRuleRange } from '@/utils/settingsValidation.utils'

interface RuleFormSheetProps {
  visible: boolean
  initialDraft: RuleDraft
  isEditing: boolean
  isSaving: boolean
  error: string | null
  // Chủ trại trên farm có chuyên gia: luật lưu xong sẽ tắt, chờ chuyên gia bật (BR-22)
  awaitsExpert: boolean
  onSave: (draft: RuleDraft) => void
  onClose: () => void
}

// Form viết hoặc sửa luật khuyến nghị (EXPERT-FR-016) trong một sheet: điều kiện (chỉ số, ≥ / ≤, giá trị, số ngày liền), việc khi
// chủ trại chấp nhận (mở phiếu công việc có tiêu đề, hoặc đổi một ngưỡng / hệ số), nguồn của luật. Kiểm cùng luật với backend
export function RuleFormSheet({ visible, initialDraft, isEditing, isSaving, error, awaitsExpert, onSave, onClose }: RuleFormSheetProps) {
  const palette = usePalette()
  const [draft, setDraft] = useState(initialDraft)
  const [isSubmitted, setSubmitted] = useState(false)
  const errors = validateRuleDraft(draft)
  const shown = (key: keyof typeof errors) => (isSubmitted ? (errors[key] ?? null) : null)
  const set = <K extends keyof RuleDraft>(key: K, value: RuleDraft[K]) => setDraft(current => ({ ...current, [key]: value }))
  const indicatorUnit = getRecommendationIndicatorLabel(draft.indicator).unit
  const parameterKeys: readonly string[] = draft.group === 'thresholds' ? THRESHOLD_KEYS : FUZZY_KEYS
  const parameterRule = getRuleParameterRule(draft.group, draft.key)

  const submit = () => {
    setSubmitted(true)
    if (Object.keys(errors).length === 0) onSave(draft)
  }

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="heading">{isEditing ? t('Sửa luật khuyến nghị') : t('Viết luật khuyến nghị')}</Text>
      <TextField
        isOnSurface
        showsTitle
        label={t('Tên luật')}
        placeholder={t('Ví dụ: Tỷ lệ về tổ thấp kéo dài')}
        value={draft.name}
        onChangeText={value => set('name', value)}
        maxLength={RULE_NAME_MAX_LENGTH}
        error={shown('name')}
      />
      <View style={styles.block}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Khi chỉ số của nhà')}
        </Text>
        <ChoiceChips<RecommendationIndicator>
          options={RECOMMENDATION_INDICATORS.map(indicator => ({ id: indicator, label: getRecommendationIndicatorLabel(indicator).label }))}
          selectedId={draft.indicator}
          onSelect={value => set('indicator', value)}
          placement="card"
          accessibilityLabel={t('Chọn chỉ số')}
        />
        <ChoiceChips
          options={[
            { id: 'LTE', label: t('Từ mức này trở xuống (≤)') },
            { id: 'GTE', label: t('Từ mức này trở lên (≥)') },
          ]}
          selectedId={draft.comparison}
          onSelect={value => set('comparison', value === 'GTE' ? 'GTE' : 'LTE')}
          placement="card"
          accessibilityLabel={t('Chọn so sánh')}
        />
        {draft.indicator === 'AIR_HOURS_OVER' && (
          <Text variant="small" color={palette.textSecondary}>
            {t('NH3, CO2 chỉ để cảnh báo, không điều khiển quạt. Luật này nên mở phiếu công việc để người kiểm tra tại nhà.')}
          </Text>
        )}
      </View>
      <View style={styles.pair}>
        <TextField
          isOnSurface
          showsTitle
          label={t('Mức ({unit}, {range})', { unit: indicatorUnit, range: formatRuleRange(RULE_VALUE_LIMITS[draft.indicator]) })}
          value={draft.value}
          onChangeText={value => set('value', value)}
          keyboardType="decimal-pad"
          error={shown('value')}
          style={styles.flex}
        />
        <TextField
          isOnSurface
          showsTitle
          label={t('Số ngày liền (1–30)')}
          value={draft.windowDays}
          onChangeText={value => set('windowDays', value)}
          keyboardType="number-pad"
          error={shown('windowDays')}
          style={styles.flex}
        />
      </View>
      <View style={styles.block}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Thì đề xuất')}
        </Text>
        <ChoiceChips
          options={[
            { id: 'WORK_ORDER', label: t('Mở phiếu công việc') },
            { id: 'PARAMETER_CHANGE', label: t('Đổi tham số') },
          ]}
          selectedId={draft.actionType}
          onSelect={value => set('actionType', value === 'PARAMETER_CHANGE' ? 'PARAMETER_CHANGE' : 'WORK_ORDER')}
          placement="card"
          accessibilityLabel={t('Chọn việc khi chấp nhận')}
        />
        {/* Nói rõ chuyện gì xảy ra khi chủ trại chấp nhận: luật không tự bật thiết bị */}
        <Text variant="small" color={palette.textSecondary}>
          {draft.actionType === 'WORK_ORDER'
            ? t('Chủ trại chấp nhận thì hệ thống mở một phiếu công việc cho kỹ thuật viên của nhà làm tay (ví dụ kiểm tra, vệ sinh, bật quạt tay). Hệ thống không tự bật thiết bị.')
            : t('Chủ trại chấp nhận thì ngưỡng hoặc hệ số này đổi cho mọi khu vực của nhà và gửi xuống bộ điều khiển; bộ điều khiển tự chạy phun sương, quạt theo giá trị mới.')}
        </Text>
        {draft.actionType === 'WORK_ORDER' ? (
          <TextField
            isOnSurface
            showsTitle
            label={t('Tiêu đề phiếu công việc')}
            placeholder={t('Ví dụ: Kiểm tra béc phun sương')}
            value={draft.title}
            onChangeText={value => set('title', value)}
            maxLength={RULE_TITLE_MAX_LENGTH}
            error={shown('title')}
          />
        ) : (
          <>
            <ChoiceChips
              options={[
                { id: 'thresholds', label: t('Ngưỡng') },
                { id: 'fuzzy', label: t('Hệ số điều khiển') },
              ]}
              selectedId={draft.group}
              onSelect={value => setDraft(current => ({ ...current, group: value === 'fuzzy' ? 'fuzzy' : 'thresholds', key: '' }))}
              placement="card"
              accessibilityLabel={t('Chọn nhóm tham số')}
            />
            <ChoiceChips
              options={parameterKeys.map(key => ({
                id: key,
                label: (draft.group === 'thresholds'
                  ? getThresholdKeyLabel(key as (typeof THRESHOLD_KEYS)[number])
                  : getFuzzyTuningLabel(key as (typeof FUZZY_KEYS)[number])
                ).label,
              }))}
              selectedId={draft.key || null}
              onSelect={value => set('key', value)}
              placement="card"
              accessibilityLabel={t('Chọn tham số')}
            />
            {shown('key') && <FormMessage message={shown('key')} />}
            <TextField
              isOnSurface
              showsTitle
              label={parameterRule ? t('Giá trị mới ({range})', { range: formatRuleRange(parameterRule) }) : t('Giá trị mới')}
              value={draft.actionValue}
              onChangeText={value => set('actionValue', value)}
              keyboardType="decimal-pad"
              error={shown('actionValue')}
            />
          </>
        )}
      </View>
      <TextField
        isOnSurface
        showsTitle
        label={t('Nguồn của luật')}
        placeholder={t('Ví dụ: phỏng vấn chủ trại, tài liệu kỹ thuật')}
        value={draft.source}
        onChangeText={value => set('source', value)}
        maxLength={RULE_SOURCE_MAX_LENGTH}
        multiline
        error={shown('source')}
      />
      {awaitsExpert && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Luật lưu xong sẽ tắt, chờ chuyên gia bật.')}
        </Text>
      )}
      <FormMessage message={error} />
      <Button label={t('Lưu luật')} onPress={submit} loading={isSaving} />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  pair: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
