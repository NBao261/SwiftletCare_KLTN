import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { CaretDownIcon, CaretUpIcon, CheckCircleIcon, CircleIcon, PlusIcon, XIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { ChoiceChip } from '@/components/ui/choice-chip'
import { FormMessage } from '@/components/ui/form-message'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useRecentInstallationPlans } from '@/hooks/installation/useRecentInstallationPlans'
import { usePalette } from '@/hooks/theme/usePalette'
import type { InstallationPlanInput, Zone } from '@/types'
import {
  DEFAULT_CHECKLIST_ITEMS,
  EXTRA_CHECKLIST_MAX_LENGTH,
  MAX_CAMERAS_PER_HOUSE,
  MAX_EXTRA_CHECKLIST,
  PLAN_NOTE_MAX_LENGTH,
  PRESET_CHECKLIST_ITEMS,
  type PlanForm,
  getChecklistCount,
  getChecklistSuggestions,
  getPlannedKinds,
  toggleSkippedItem,
  toPlanInput,
  validatePlanForm,
} from '@/utils/installationPlan.utils'
import { t } from '@/utils/i18n.utils'

// Số dòng của danh sách chọn mục checklist hiện được trước khi cuộn (như CappedList)
const PICKER_VISIBLE_ROWS = 5
// Cao ô TextField một dòng (components/ui/text-field styles.box minHeight)
const EXTRA_VALUE_HEIGHT = 52
const CAMERA_COUNTS = Array.from({ length: MAX_CAMERAS_PER_HOUSE + 1 }, (_, count) => String(count))

interface InstallationPlanFormSheetProps {
  visible: boolean
  // true: sửa kế hoạch nháp; false: lập mới
  isEditing: boolean
  zones: Zone[]
  // Zone đã có Bộ điều khiển đang chạy: không lắp thêm được (backend 409 ZONE_HAS_CONTROLLER)
  takenZoneIds: ReadonlySet<string>
  initialForm: PlanForm
  isSubmitting: boolean
  error: string | null
  onSubmit: (input: InstallationPlanInput) => void
  onClose: () => void
}

// Lập hoặc sửa kế hoạch lắp đặt (FARM-FR-016): chọn Zone lắp Bộ điều khiển (mỗi Zone một bộ), số camera đếm chim của nhà (0–2),
// ghi chú cho Quản trị viên, mục kiểm có sẵn giữ hay bỏ và mục thêm cho mọi phiếu lắp đặt; lưu thành nháp, gửi ở trang kế hoạch.
// Màn mở sheet bằng key mới mỗi lần để form lấy lại giá trị đầu
export function InstallationPlanFormSheet({
  visible,
  isEditing,
  zones,
  takenZoneIds,
  initialForm,
  isSubmitting,
  error,
  onSubmit,
  onClose,
}: InstallationPlanFormSheetProps) {
  const palette = usePalette()
  const [form, setForm] = useState<PlanForm>(initialForm)
  const [isSubmitted, setSubmitted] = useState(false)
  // Ô "Thêm mục" mở danh sách chọn như web: mục đã dùng ở kế hoạch trước, mục soạn sẵn, cuối cùng Khác (tự nhập)
  const [isPickerOpen, setPickerOpen] = useState(false)
  // Cao đo được của các dòng đầu trong danh sách chọn; đủ 5 dòng thì khung giữ đúng cao đó và cuộn phần còn lại
  const [pickerRowHeights, setPickerRowHeights] = useState<number[]>([])
  const measuredPickerRows = pickerRowHeights.slice(0, PICKER_VISIBLE_ROWS)
  const pickerHeight =
    measuredPickerRows.length === PICKER_VISIBLE_ROWS && measuredPickerRows.every(height => height > 0)
      ? measuredPickerRows.reduce((total, height) => total + height, 0)
      : undefined
  const measurePickerRow = (index: number, height: number) =>
    setPickerRowHeights(current => {
      if (current[index] === height) return current
      const next = [...current]
      next[index] = height
      return next
    })
  // Mục checklist đang sửa: mục đã chọn hiện một dòng, dài thì "…"; chạm vào mới mở ô gõ với đủ chữ
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const recentPlansQuery = useRecentInstallationPlans(visible)
  const suggestions = getChecklistSuggestions(
    recentPlansQuery.data ?? [],
    form.extraChecklist,
    PRESET_CHECKLIST_ITEMS.map(item => t(item)),
  )
  const formError = validatePlanForm(form)
  const plannedKinds = getPlannedKinds(form)
  const isEveryZoneTaken = zones.length > 0 && zones.every(zone => takenZoneIds.has(zone._id))

  const toggleZone = (zoneId: string) =>
    setForm(current => ({
      ...current,
      controllerZoneIds: current.controllerZoneIds.includes(zoneId)
        ? current.controllerZoneIds.filter(id => id !== zoneId)
        : [...current.controllerZoneIds, zoneId],
    }))
  const setExtra = (index: number, text: string) =>
    setForm(current => ({
      ...current,
      extraChecklist: current.extraChecklist.map((item, itemIndex) => (itemIndex === index ? text : item)),
    }))
  // Chọn một gợi ý thì thêm đúng chữ đó; Khác thêm dòng trống để tự gõ; chọn xong danh sách đóng lại
  const addExtra = (text: string) => {
    // Khác (tự nhập): mở ô gõ của dòng mới luôn
    if (!text) setEditingIndex(form.extraChecklist.length)
    setForm(current => ({ ...current, extraChecklist: [...current.extraChecklist, text] }))
    setPickerOpen(false)
  }
  const removeExtra = (index: number) => {
    setEditingIndex(null)
    setForm(current => ({ ...current, extraChecklist: current.extraChecklist.filter((_, itemIndex) => itemIndex !== index) }))
  }

  const submit = () => {
    setSubmitted(true)
    if (!formError) onSubmit(toPlanInput(form))
  }

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.body}>
        <Text variant="heading" accessibilityRole="header">
          {isEditing ? t('Sửa kế hoạch lắp đặt') : t('Lập kế hoạch lắp đặt')}
        </Text>

        <View style={styles.field}>
          <Text variant="body" weight="semiBold">
            {t('Bộ điều khiển (mỗi Zone một bộ)')}
          </Text>
          {zones.length === 0 ? (
            <Text variant="small" color={palette.textSecondary}>
              {t('Nhà chưa có Zone. Thêm Zone trước để đặt Bộ điều khiển.')}
            </Text>
          ) : (
            zones.map((zone, index) => {
              const isTaken = takenZoneIds.has(zone._id)
              const isChosen = form.controllerZoneIds.includes(zone._id)
              return (
                <View
                  key={zone._id}
                  style={[styles.zoneRow, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
                >
                  <View style={styles.flex}>
                    <Text variant="body">{zone.name}</Text>
                    <Text variant="small" color={palette.textSecondary}>
                      {isTaken ? t('Đã có Bộ điều khiển') : isChosen ? t('Sẽ lắp 1 Bộ điều khiển') : t('Chưa có Bộ điều khiển')}
                    </Text>
                  </View>
                  {!isTaken && (
                    <ChoiceChip
                      label={t('Lắp')}
                      isSelected={isChosen}
                      onPress={() => toggleZone(zone._id)}
                      accessibilityLabel={t('Lắp Bộ điều khiển ở {zone}', { zone: zone.name })}
                    />
                  )}
                </View>
              )
            })
          )}
          {isEveryZoneTaken && (
            <Text variant="small" color={palette.textSecondary}>
              {t(
                'Mọi Zone đã có Bộ điều khiển. Muốn lắp thêm thì thêm Zone mới trước; kế hoạch này vẫn lập được cho camera đếm chim.',
              )}
            </Text>
          )}
        </View>

        <View style={styles.field}>
          <Text variant="body" weight="semiBold">
            {t('Camera đếm chim của nhà (0–2)')}
          </Text>
          <ChoiceChips
            options={CAMERA_COUNTS.map(count => ({ id: count, label: count }))}
            selectedId={String(form.cameras)}
            onSelect={count => setForm(current => ({ ...current, cameras: Number(count) }))}
            accessibilityLabel={t('Số camera đếm chim')}
          />
        </View>

        <TextField
          label={t('Ghi chú cho Quản trị viên')}
          showsTitle
          isOnSurface
          multiline
          value={form.note}
          onChangeText={note => setForm(current => ({ ...current, note }))}
          maxLength={PLAN_NOTE_MAX_LENGTH}
        />

        {/* Mục kiểm có sẵn của từng loại máy đang lắp: bỏ chọn thì phiếu lắp đặt không có mục đó, như web */}
        <View style={styles.field}>
          <Text variant="body" weight="semiBold">
            {t('Danh sách kiểm lắp đặt')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {plannedKinds.length > 0
              ? t('Kỹ thuật viên chỉ thấy các mục được chọn ở đây.')
              : t('Chọn thiết bị cần lắp ở trên để chọn mục kiểm.')}
          </Text>
          {plannedKinds.map(kind => (
            <View key={kind} style={[styles.picker, { borderColor: palette.border }]}>
              <View style={styles.pickerRow}>
                <Text variant="body" weight="semiBold" style={styles.flex}>
                  {kind === 'SENSOR' ? t('Bộ điều khiển') : t('Camera đếm chim')}
                </Text>
                <Text variant="small" color={palette.textSecondary}>
                  {t('{n} mục mỗi thiết bị', { n: getChecklistCount(form, kind) })}
                </Text>
              </View>
              {DEFAULT_CHECKLIST_ITEMS[kind].map((item, index) => {
                const isKept = !form.skipChecklist[kind].includes(index)
                const MarkIcon = isKept ? CheckCircleIcon : CircleIcon
                return (
                  <Pressable
                    key={item}
                    style={[styles.pickerRow, { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
                    onPress={() =>
                      setForm(current => ({
                        ...current,
                        skipChecklist: toggleSkippedItem(current.skipChecklist, kind, index),
                      }))
                    }
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isKept }}
                    accessibilityLabel={t(item)}
                  >
                    <MarkIcon
                      size={20}
                      color={isKept ? palette.text : palette.textSecondary}
                      weight={isKept ? 'fill' : 'regular'}
                    />
                    <Text variant="body" color={isKept ? undefined : palette.textSecondary} style={styles.flex}>
                      {t(item)}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          ))}
        </View>

        <View style={styles.field}>
          <Text variant="body" weight="semiBold">
            {t('Mục checklist thêm cho mọi phiếu lắp đặt')}
          </Text>
          {form.extraChecklist.map((item, index) => (
            <View key={index} style={styles.extraRow}>
              <View style={styles.flex}>
                {editingIndex === index || !item.trim() ? (
                  <TextField
                    label={t('Mục {n}', { n: index + 1 })}
                    isOnSurface
                    value={item}
                    autoFocus={editingIndex === index}
                    onFocus={() => setEditingIndex(index)}
                    onBlur={() => setEditingIndex(current => (current === index ? null : current))}
                    onChangeText={text => setExtra(index, text)}
                    maxLength={EXTRA_CHECKLIST_MAX_LENGTH}
                    placeholder={t('VD: Ảnh đường ống nước')}
                  />
                ) : (
                  <Pressable
                    onPress={() => setEditingIndex(index)}
                    style={[styles.extraValue, { backgroundColor: palette.surfaceStrong }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('Mục {n}: {text}', { n: index + 1, text: item })}
                    accessibilityHint={t('Chạm để sửa mục')}
                  >
                    <Text variant="body" numberOfLines={1}>
                      {item}
                    </Text>
                  </Pressable>
                )}
              </View>
              <IconButton icon={XIcon} label={t('Xoá mục {n}', { n: index + 1 })} onPress={() => removeExtra(index)} />
            </View>
          ))}
          {form.extraChecklist.length < MAX_EXTRA_CHECKLIST &&
            (suggestions.length > 0 ? (
              <View style={[styles.picker, { borderColor: palette.border }]}>
                <Pressable
                  style={styles.pickerRow}
                  onPress={() => setPickerOpen(isOpen => !isOpen)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isPickerOpen }}
                  accessibilityLabel={t('Thêm mục')}
                >
                  <Text variant="body" style={styles.flex}>
                    {`+ ${t('Thêm mục')}`}
                  </Text>
                  {isPickerOpen ? (
                    <CaretUpIcon size={16} color={palette.textSecondary} />
                  ) : (
                    <CaretDownIcon size={16} color={palette.textSecondary} />
                  )}
                </Pressable>
                {isPickerOpen && (
                  // Hiện 5 dòng đầu, còn lại cuộn trong khung (chiều cao đo từ dòng thật vì dòng dài xuống 2–3 hàng chữ)
                  <ScrollView
                    style={pickerHeight ? { maxHeight: pickerHeight } : undefined}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                  >
                    {[...suggestions, null].map((item, index) => (
                      <Pressable
                        key={item ?? 'other'}
                        onLayout={
                          index < PICKER_VISIBLE_ROWS
                            ? event => measurePickerRow(index, event.nativeEvent.layout.height)
                            : undefined
                        }
                        style={[styles.pickerRow, { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
                        onPress={() => addExtra(item ?? '')}
                        accessibilityRole="button"
                        accessibilityLabel={item ?? t('Khác (tự nhập)')}
                      >
                        <Text variant="body" style={styles.flex}>
                          {item ?? t('Khác (tự nhập)')}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </View>
            ) : (
              <Button
                label={t('Thêm mục')}
                variant="outline"
                size="sm"
                trailingIcon={PlusIcon}
                onPress={() => addExtra('')}
                style={styles.start}
              />
            ))}
        </View>

        <FormMessage message={(isSubmitted ? formError : null) ?? error} tone="error" />
        <Button label={t('Lưu nháp')} onPress={submit} loading={isSubmitting} />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  body: { gap: Spacing.lg },
  field: { gap: Spacing.sm },
  zoneRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingTop: Spacing.sm },
  extraRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  // Cùng cỡ và bo của ô TextField một dòng, để đổi qua lại khi chạm sửa không làm form nhảy
  extraValue: {
    minHeight: EXTRA_VALUE_HEIGHT,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  picker: { borderWidth: BorderWidth.strong, borderRadius: Radius.md, overflow: 'hidden' },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
})
