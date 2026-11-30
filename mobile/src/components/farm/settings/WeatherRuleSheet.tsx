import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { WeatherMetric, WeatherRule } from '@/types'
import { getWeatherMetricLabel } from '@/utils/label.utils'
import {
  formatRuleRange,
  parseNumberInput,
  toInputText,
  validateWeatherRuleDraft,
  WEATHER_DURATION_RULE,
  WEATHER_METRIC_RULES,
  WEATHER_OFFSET_RULE,
  type WeatherRuleDraft,
} from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

const WEATHER_METRICS: readonly WeatherMetric[] = ['temperature', 'humidity', 'rain']
// Luật mới mặc định bù 60 phút, cùng giá trị với form thêm luật trên web (WeatherRuleAddForm)
const DEFAULT_DURATION_MIN = 60

interface WeatherRuleSheetProps {
  // null: thêm luật mới
  initial: WeatherRule | null
  onSubmit: (rule: WeatherRule) => void
  // Chỉ có khi sửa luật đã có
  onDelete?: () => void
  onClose: () => void
}

// Ba ô số của một chỉ số; mỗi chỉ số giữ bản nháp riêng
type MetricFields = Omit<WeatherRuleDraft, 'metric'>

// Bản nháp ban đầu của từng chỉ số: chỉ số của luật đang sửa lấy giá trị đã lưu, chỉ số khác bắt đầu trống (thời hạn mặc định)
function buildInitialFields(initial: WeatherRule | null): Record<WeatherMetric, MetricFields> {
  const empty: MetricFields = { min: '', offset: '', duration: toInputText(DEFAULT_DURATION_MIN) }
  const fields = { temperature: { ...empty }, humidity: { ...empty }, rain: { ...empty } }
  if (initial) {
    fields[initial.metric] = {
      min: toInputText(initial.min),
      offset: toInputText(initial.offset_pct),
      duration: toInputText(initial.duration_min ?? DEFAULT_DURATION_MIN),
    }
  }
  return fields
}

// Sheet nhập một luật bù thời tiết (ENV-FR-030, BR-38): chỉ số dự báo, ngưỡng, điểm % cộng vào mức phun (âm là giảm), thời hạn,
// bật / tắt. Mỗi chỉ số (nhiệt độ, độ ẩm, lượng mưa) có ngưỡng, đơn vị và khoảng khác nhau nên giữ bản nháp riêng: đổi chip không
// mang số của chỉ số trước sang, quay lại chip cũ thì thấy lại số đang gõ dở. "Xong" chỉ đổi bản nháp của mục; lưu cả danh sách ở
// nút Cập nhật của mục
export function WeatherRuleSheet({ initial, onSubmit, onDelete, onClose }: WeatherRuleSheetProps) {
  const palette = usePalette()
  const [metric, setMetric] = useState<WeatherMetric>(initial?.metric ?? 'temperature')
  const [fieldsByMetric, setFieldsByMetric] = useState(() => buildInitialFields(initial))
  const [isActive, setActive] = useState(initial?.active ?? true)
  const draft: WeatherRuleDraft = { metric, ...fieldsByMetric[metric] }
  const errors = validateWeatherRuleDraft(draft)
  const hasErrors = Object.keys(errors).length > 0
  const { label: metricLabel, unit } = getWeatherMetricLabel(metric)

  const change = (field: keyof MetricFields, value: string) =>
    setFieldsByMetric(current => ({ ...current, [metric]: { ...current[metric], [field]: value } }))

  const submit = () => {
    if (hasErrors) return
    onSubmit({
      ...(initial?._id ? { _id: initial._id } : {}),
      metric: draft.metric,
      min: parseNumberInput(draft.min) as number,
      offset_pct: parseNumberInput(draft.offset) as number,
      duration_min: parseNumberInput(draft.duration) as number,
      active: isActive,
    })
  }

  return (
    <BottomSheet visible onClose={onClose}>
      <Text variant="heading">{initial ? t('Sửa luật bù thời tiết') : t('Thêm luật bù thời tiết')}</Text>
      <View style={styles.field}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Khi dự báo 2 giờ tới')}
        </Text>
        <ChoiceChips
          options={WEATHER_METRICS.map(metric => ({ id: metric, label: getWeatherMetricLabel(metric).label }))}
          selectedId={metric}
          onSelect={setMetric}
          placement="card"
          accessibilityLabel={t('Chọn chỉ số dự báo')}
        />
      </View>
      <TextField
        isOnSurface
        label={t('{metric} từ ({unit}, {range})', {
          metric: metricLabel,
          unit,
          range: formatRuleRange(WEATHER_METRIC_RULES[metric]),
        })}
        showsTitle
        value={draft.min}
        onChangeText={value => change('min', value)}
        keyboardType="decimal-pad"
        error={draft.min ? errors.min : null}
      />
      <TextField
        isOnSurface
        label={t('Điểm % cộng vào mức phun, âm là giảm ({range})', { range: formatRuleRange(WEATHER_OFFSET_RULE) })}
        showsTitle
        value={draft.offset}
        onChangeText={value => change('offset', value)}
        keyboardType="numbers-and-punctuation"
        error={draft.offset ? errors.offset : null}
      />
      <TextField
        isOnSurface
        label={t('Thời hạn mỗi lần bù (phút, {range})', { range: formatRuleRange(WEATHER_DURATION_RULE) })}
        showsTitle
        value={draft.duration}
        onChangeText={value => change('duration', value)}
        keyboardType="number-pad"
        error={draft.duration ? errors.duration : null}
      />
      <View style={styles.switchRow}>
        <Text variant="body" style={styles.flex}>
          {t('Đang dùng luật này')}
        </Text>
        <Switch value={isActive} onValueChange={setActive} accessibilityLabel={t('Đang dùng luật này')} />
      </View>
      <Button label={t('Xong')} onPress={submit} disabled={hasErrors} />
      {onDelete && <Button label={t('Xoá luật')} variant="link" color={palette.alert} onPress={onDelete} style={styles.center} />}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  field: { gap: Spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  center: { alignSelf: 'center' },
})
