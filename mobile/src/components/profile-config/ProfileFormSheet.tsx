import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { CopyIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { OptionSheet } from '@/components/farm/OptionSheet'
import { SettingsInput } from '@/components/farm/settings/SettingsInput'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HouseStage } from '@/types'
import { t } from '@/utils/i18n.utils'
import { getDetectionTuningLabel, getFuzzyTuningLabel, getHouseStageLabel, getThresholdKeyLabel } from '@/utils/label.utils'
import {
  DETECTION_KEYS,
  fillDraftFromZone,
  FUZZY_KEYS,
  getProfileGroupLabel,
  hasProfileDraftErrors,
  MAX_SPEAKER_WINDOWS,
  PROFILE_GROUPS,
  THRESHOLD_KEYS,
  validateProfileDraft,
  type ProfileDraft,
  type ProfileGroupKey,
} from '@/utils/profile.utils'
import {
  DETECTION_TUNING_RULES,
  formatRuleRange,
  FUZZY_TUNING_RULES,
  NAME_MAX_LENGTH,
  THRESHOLD_RULES,
  type DraftErrors,
  type NumberRule,
} from '@/utils/settingsValidation.utils'

const NO_STAGE = 'none'
const STAGES: readonly HouseStage[] = ['ATTRACTING', 'OCCUPIED']

interface ProfileFormSheetProps {
  visible: boolean
  farmId: string
  // Bản nháp lúc mở: hồ sơ đang sửa, hoặc hồ sơ mới
  initialDraft: ProfileDraft
  isEditing: boolean
  // Chữ nút lưu: "Lưu và duyệt" (chuyên gia) hoặc "Lưu bản nháp" (chủ trại)
  saveLabel: string
  isSaving: boolean
  // Câu lỗi khi lưu (đã dịch), null là không có
  error: string | null
  onSave: (draft: ProfileDraft) => void
  onClose: () => void
}

// Các ô số của một nhóm: tên kèm đơn vị bên trái, ô nhập bên phải, khoảng hợp lệ hoặc lỗi bên dưới
function NumberRows<K extends string>({
  keys,
  rules,
  values,
  errors,
  showsErrors,
  getLabel,
  onChange,
}: {
  keys: readonly K[]
  rules: Record<K, NumberRule>
  values: Record<K, string>
  errors: DraftErrors<K>
  showsErrors: boolean
  getLabel: (key: K) => { label: string; unit: string }
  onChange: (key: K, text: string) => void
}) {
  const palette = usePalette()
  return (
    <View style={styles.rows}>
      {keys.map(key => {
        const { label, unit } = getLabel(key)
        const error = showsErrors ? errors[key] : undefined
        return (
          <View key={key} style={styles.numberRow}>
            <View style={styles.flex}>
              <Text variant="small" weight="medium">
                {unit ? `${label} (${unit})` : label}
              </Text>
              <Text variant="small" color={error ? palette.alert : palette.textSecondary}>
                {error ?? formatRuleRange(rules[key])}
              </Text>
            </View>
            <View style={styles.input}>
              <SettingsInput
                value={values[key]}
                onChangeText={text => onChange(key, text)}
                label={label}
                align="right"
                keyboardType="decimal-pad"
                hasError={Boolean(error)}
              />
            </View>
          </View>
        )
      })}
    </View>
  )
}

// Form soạn hoặc sửa hồ sơ cấu hình (EXPERT-FR-014) trong một sheet. Bớt bước: "Lấy giá trị từ khu vực…" điền sẵn ngưỡng, hệ số,
// tham số phát hiện từ một Zone đang chạy; người dùng bật nhóm cần có rồi chỉ sửa phần khác. Kiểm cùng luật với backend, lỗi hiện
// dưới từng ô sau lần bấm Lưu đầu tiên
export function ProfileFormSheet({
  visible,
  farmId,
  initialDraft,
  isEditing,
  saveLabel,
  isSaving,
  error,
  onSave,
  onClose,
}: ProfileFormSheetProps) {
  const palette = usePalette()
  const directory = useZoneDirectory()
  const [draft, setDraft] = useState(initialDraft)
  const [isSubmitted, setSubmitted] = useState(false)
  const [isZoneSheetOpen, setZoneSheetOpen] = useState(false)
  const errors = validateProfileDraft(draft)

  // Zone của farm, ghi kèm tên nhà để chọn đúng chỗ
  const zoneOptions = [...directory.zoneById.values()]
    .filter(zone => directory.houseById.get(zone.house_id)?.farm_id === farmId)
    .map(zone => ({ id: zone._id, label: zone.name, caption: directory.houseById.get(zone.house_id)?.name }))

  const toggleGroup = (group: ProfileGroupKey, isOn: boolean) =>
    setDraft(current => ({ ...current, groups: { ...current.groups, [group]: isOn } }))

  const submit = () => {
    setSubmitted(true)
    if (!hasProfileDraftErrors(errors)) onSave(draft)
  }

  const renderGroupBody = (group: ProfileGroupKey) => {
    if (group === 'thresholds') {
      return (
        <NumberRows
          keys={THRESHOLD_KEYS}
          rules={THRESHOLD_RULES}
          values={draft.thresholds}
          errors={errors.thresholds}
          showsErrors={isSubmitted}
          getLabel={getThresholdKeyLabel}
          onChange={(key, text) => setDraft(current => ({ ...current, thresholds: { ...current.thresholds, [key]: text } }))}
        />
      )
    }
    if (group === 'fuzzy_tuning') {
      return (
        <>
          <NumberRows
            keys={FUZZY_KEYS}
            rules={FUZZY_TUNING_RULES}
            values={draft.fuzzy}
            errors={errors.fuzzy}
            showsErrors={isSubmitted}
            getLabel={getFuzzyTuningLabel}
            onChange={(key, text) => setDraft(current => ({ ...current, fuzzy: { ...current.fuzzy, [key]: text } }))}
          />
          <View style={styles.numberRow}>
            <Text variant="small" weight="medium" style={styles.flex}>
              {getFuzzyTuningLabel('fuzzy_input_filter').label}
            </Text>
            <Switch
              value={draft.inputFilter}
              onValueChange={value => setDraft(current => ({ ...current, inputFilter: value }))}
              accessibilityLabel={getFuzzyTuningLabel('fuzzy_input_filter').label}
            />
          </View>
        </>
      )
    }
    if (group === 'detection_tuning') {
      return (
        <NumberRows
          keys={DETECTION_KEYS}
          rules={DETECTION_TUNING_RULES}
          values={draft.detection}
          errors={errors.detection}
          showsErrors={isSubmitted}
          getLabel={getDetectionTuningLabel}
          onChange={(key, text) => setDraft(current => ({ ...current, detection: { ...current.detection, [key]: text } }))}
        />
      )
    }
    return (
      <View style={styles.rows}>
        <View style={styles.numberRow}>
          <Text variant="small" weight="medium" style={styles.flex}>
            {t('Bật lịch phát loa')}
          </Text>
          <Switch
            value={draft.speakerEnabled}
            onValueChange={value => setDraft(current => ({ ...current, speakerEnabled: value }))}
            accessibilityLabel={t('Bật lịch phát loa')}
          />
        </View>
        {draft.speakerWindows.map((window, index) => (
          <View key={index} style={styles.numberRow}>
            <Text variant="small" style={styles.flex}>
              {t('Khung {n}', { n: index + 1 })}
            </Text>
            {(['start', 'end'] as const).map(field => (
              <View key={field} style={styles.input}>
                <SettingsInput
                  value={window[field]}
                  onChangeText={text =>
                    setDraft(current => ({
                      ...current,
                      speakerWindows: current.speakerWindows.map((item, position) =>
                        position === index ? { ...item, [field]: text } : item,
                      ),
                    }))
                  }
                  label={field === 'start' ? t('Từ (HH:00)') : t('Đến (HH:00)')}
                  placeholder={field === 'start' ? '05:00' : '07:00'}
                  align="right"
                  keyboardType="numbers-and-punctuation"
                />
              </View>
            ))}
          </View>
        ))}
        {draft.speakerWindows.length < MAX_SPEAKER_WINDOWS ? (
          <Button
            label={t('Thêm khung 2')}
            variant="link"
            onPress={() =>
              setDraft(current => ({ ...current, speakerWindows: [...current.speakerWindows, { start: '05:00', end: '07:00' }] }))
            }
          />
        ) : (
          <Button
            label={t('Bỏ khung 2')}
            variant="link"
            onPress={() => setDraft(current => ({ ...current, speakerWindows: current.speakerWindows.slice(0, 1) }))}
          />
        )}
        {isSubmitted && errors.speaker && <FormMessage message={errors.speaker} />}
      </View>
    )
  }

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="heading">{isEditing ? t('Sửa hồ sơ cấu hình') : t('Soạn hồ sơ cấu hình')}</Text>
      <TextField
        isOnSurface
        showsTitle
        label={t('Tên hồ sơ')}
        placeholder={t('Ví dụ: Nhà dẫn dụ mùa khô')}
        value={draft.name}
        onChangeText={name => setDraft(current => ({ ...current, name }))}
        maxLength={NAME_MAX_LENGTH}
        error={isSubmitted ? errors.name : null}
      />
      <View style={styles.rows}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Giai đoạn nhà (không bắt buộc)')}
        </Text>
        <ChoiceChips
          options={[
            { id: NO_STAGE, label: t('Không chỉ định') },
            ...STAGES.map(stage => ({ id: stage, label: getHouseStageLabel(stage) })),
          ]}
          selectedId={draft.stage ?? NO_STAGE}
          onSelect={id => setDraft(current => ({ ...current, stage: id === NO_STAGE ? null : (id as HouseStage) }))}
          placement="card"
          accessibilityLabel={t('Chọn giai đoạn nhà')}
        />
      </View>
      {zoneOptions.length > 0 && (
        <Button
          label={t('Lấy giá trị từ khu vực…')}
          variant="secondary"
          trailingIcon={CopyIcon}
          onPress={() => setZoneSheetOpen(true)}
        />
      )}
      {PROFILE_GROUPS.map(group => (
        <View key={group} style={[styles.group, { borderTopColor: palette.divider }]}>
          <View style={styles.numberRow}>
            <Text variant="body" weight="semiBold" style={styles.flex}>
              {getProfileGroupLabel(group)}
            </Text>
            <Switch
              value={draft.groups[group]}
              onValueChange={value => toggleGroup(group, value)}
              accessibilityLabel={t('Có nhóm {group} trong hồ sơ', { group: getProfileGroupLabel(group) })}
            />
          </View>
          {draft.groups[group] && renderGroupBody(group)}
        </View>
      ))}
      {isSubmitted && errors.groups && <FormMessage message={errors.groups} />}
      <FormMessage message={error} />
      <Button label={saveLabel} onPress={submit} loading={isSaving} />
      <OptionSheet
        visible={isZoneSheetOpen}
        title={t('Lấy giá trị từ khu vực')}
        options={zoneOptions}
        onSelect={zoneId => {
          const zone = directory.zoneById.get(zoneId)
          if (zone) setDraft(current => fillDraftFromZone(current, zone))
          setZoneSheetOpen(false)
        }}
        onClose={() => setZoneSheetOpen(false)}
      />
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  rows: { gap: Spacing.sm },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  input: { width: 92 },
  group: { gap: Spacing.md, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
  flex: { flex: 1 },
})
