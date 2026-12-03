import { useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { PlusIcon, TrashIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { IconButton } from '@/components/ui/icon-button'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { useSaveMaintenancePlan } from '@/hooks/maintenance/useSaveMaintenancePlan'
import { usePalette } from '@/hooks/theme/usePalette'
import type { MaintenanceBasis, MaintenanceEquipment, MaintenancePlan } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { t } from '@/utils/i18n.utils'
import { getMaintenanceBasisLabel, getMaintenanceEquipmentLabel } from '@/utils/label.utils'
import {
  CHECKLIST_ITEM_MAX_LENGTH,
  CHECKLIST_MAX_ITEMS,
  MAINTENANCE_EQUIPMENTS,
  PLAN_NOTE_MAX_LENGTH,
  PLAN_SOURCE_MAX_LENGTH,
  getFilledChecklist,
  getMaintenanceBases,
  parsePlanInterval,
  validateMaintenancePlan,
  type MaintenancePlanErrors,
} from '@/utils/maintenance.utils'

// Nhãn ô chu kỳ theo cách tính hạn, cùng web
const INTERVAL_LABELS: Record<MaintenanceBasis, string> = {
  RUN_HOURS: 'Số giờ chạy',
  SWITCHES: 'Số lần bật tắt',
  CALENDAR: 'Số ngày',
}

interface MaintenancePlanFormSheetProps {
  // Nhà của kế hoạch: nhà đang lọc khi tạo, nhà của kế hoạch khi sửa
  house: { id: string; name: string }
  // null = tạo mới
  plan: MaintenancePlan | null
  onSaved: (message: string) => void
  onClose: () => void
}

// Chủ trại tạo hoặc sửa kế hoạch bảo trì của một nhà (OPS-FR-005), như popup của web: việc bảo trì, cách tính hạn (khoá khi sửa), chu
// kỳ, danh sách kiểm (thêm, xoá mục, tối đa 30), nguồn của chu kỳ, ghi chú. Nút Huỷ / Tạo nằm ngay dưới các ô để nâng lên cùng bàn
// phím. Đã nhập gì mà đóng thì hỏi lại
export function MaintenancePlanFormSheet({ house, plan, onSaved, onClose }: MaintenancePlanFormSheetProps) {
  const palette = usePalette()
  const savePlan = useSaveMaintenancePlan()
  const initial = {
    equipment: plan?.equipment ?? ('PUMP' as MaintenanceEquipment),
    basis: plan?.basis ?? ('RUN_HOURS' as MaintenanceBasis),
    intervalText: plan ? String(plan.interval) : '',
    checklist: plan?.checklist_template.length ? plan.checklist_template : [''],
    source: plan?.source ?? '',
    note: plan?.note ?? '',
  }
  const [equipment, setEquipment] = useState<MaintenanceEquipment>(initial.equipment)
  const [basis, setBasis] = useState<MaintenanceBasis>(initial.basis)
  const [intervalText, setIntervalText] = useState(initial.intervalText)
  const [checklist, setChecklist] = useState<string[]>(initial.checklist)
  const [source, setSource] = useState(initial.source)
  const [note, setNote] = useState(initial.note)
  const [errors, setErrors] = useState<MaintenancePlanErrors>({})
  const isEditing = plan !== null
  const bases = getMaintenanceBases(equipment)
  const isDirty =
    JSON.stringify({ equipment, basis, intervalText, checklist, source, note }) !==
    JSON.stringify({ ...initial, checklist: initial.checklist })

  const close = () => {
    if (savePlan.isPending) return
    if (!isDirty) {
      onClose()
      return
    }
    NativeAlert.alert(t('Bỏ thay đổi?'), t('Những gì bạn vừa nhập sẽ không được lưu.'), [
      { text: t('Nhập tiếp'), style: 'cancel' },
      { text: t('Bỏ thay đổi'), style: 'destructive', onPress: onClose },
    ])
  }

  // Đổi việc bảo trì thì về cách tính đầu tiên hợp lệ của việc đó
  const changeEquipment = (next: MaintenanceEquipment) => {
    setEquipment(next)
    setBasis(getMaintenanceBases(next)[0])
  }

  const changeItem = (index: number, value: string) =>
    setChecklist(items => items.map((item, itemIndex) => (itemIndex === index ? value : item)))

  const submit = () => {
    const nextErrors = validateMaintenancePlan({ interval: intervalText, checklist, source })
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return
    const fields = {
      interval: parsePlanInterval(intervalText),
      checklist_template: getFilledChecklist(checklist),
      source: source.trim(),
      // Tạo mới bỏ ghi chú trống như web; sửa thì gửi chuỗi rỗng để xoá ghi chú cũ
      note: note.trim() || (isEditing ? '' : undefined),
    }
    savePlan.mutate(
      plan ? { planId: plan._id, fields } : { planId: null, plan: { ...fields, house_id: house.id, equipment, basis } },
      { onSuccess: () => onSaved(isEditing ? t('Đã lưu kế hoạch bảo trì') : t('Đã tạo kế hoạch bảo trì')) },
    )
  }

  const saveError = savePlan.error
    ? !isEditing && readApiError(savePlan.error).status === 409
      ? t('Nhà này đã có kế hoạch cho việc bảo trì này')
      : getSettingsErrorMessage(savePlan.error)
    : null

  return (
    <BottomSheet visible onClose={close}>
      <Text variant="heading">
        {isEditing ? t('Sửa kế hoạch · {house}', { house: house.name }) : t('Tạo kế hoạch bảo trì · {house}', { house: house.name })}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {isEditing
          ? t('Không đổi được việc bảo trì và cách tính hạn sau khi tạo. Đổi chu kỳ thì hạn tính lại từ lần bảo trì gần nhất.')
          : t('Bơm và quạt tính theo bộ đếm của mọi bộ điều khiển trong nhà; việc khác tính theo lịch, hạn đầu là hôm nay cộng chu kỳ.')}
      </Text>
      <View style={styles.field}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Việc bảo trì')}
        </Text>
        <ChoiceChips
          placement="card"
          options={MAINTENANCE_EQUIPMENTS.map(item => ({ id: item, label: getMaintenanceEquipmentLabel(item) }))}
          selectedId={equipment}
          onSelect={changeEquipment}
          disabled={isEditing || savePlan.isPending}
          accessibilityLabel={t('Việc bảo trì')}
        />
      </View>
      <View style={styles.field}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Cách tính hạn')}
        </Text>
        <ChoiceChips
          placement="card"
          options={bases.map(item => ({ id: item, label: getMaintenanceBasisLabel(item) }))}
          selectedId={basis}
          onSelect={setBasis}
          disabled={isEditing || bases.length === 1 || savePlan.isPending}
          accessibilityLabel={t('Cách tính hạn')}
        />
      </View>
      <TextField
        isOnSurface
        showsTitle
        label={t(INTERVAL_LABELS[basis])}
        value={intervalText}
        onChangeText={setIntervalText}
        keyboardType="decimal-pad"
        error={errors.interval ? t(errors.interval) : null}
        editable={!savePlan.isPending}
      />
      <View style={styles.field}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Danh sách kiểm')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {t('Các mục kỹ thuật viên đánh dấu khi bảo trì, tối đa {max} mục.', { max: CHECKLIST_MAX_ITEMS })}
        </Text>
        {checklist.map((item, index) => (
          // Mục chỉ có chữ, không có mã riêng nên khoá theo vị trí
          <View key={index} style={styles.itemRow}>
            <TextField
              isOnSurface
              label={t('Mục {index}', { index: index + 1 })}
              placeholder={t('VD: Vệ sinh lưới lọc bơm')}
              value={item}
              onChangeText={value => changeItem(index, value)}
              maxLength={CHECKLIST_ITEM_MAX_LENGTH}
              editable={!savePlan.isPending}
              style={styles.flex}
            />
            <IconButton
              icon={TrashIcon}
              label={t('Xoá mục {index}', { index: index + 1 })}
              onPress={
                checklist.length > 1 && !savePlan.isPending
                  ? () => setChecklist(items => items.filter((_, itemIndex) => itemIndex !== index))
                  : undefined
              }
            />
          </View>
        ))}
        <FormMessage message={errors.checklist ? t(errors.checklist, { max: CHECKLIST_MAX_ITEMS }) : null} />
        <Button
          label={t('Thêm mục')}
          variant="outline"
          size="sm"
          trailingIcon={PlusIcon}
          onPress={() => setChecklist(items => [...items, ''])}
          disabled={checklist.length >= CHECKLIST_MAX_ITEMS || savePlan.isPending}
          style={styles.addButton}
        />
      </View>
      <TextField
        isOnSurface
        showsTitle
        label={t('Nguồn của chu kỳ')}
        placeholder={t('VD: Hướng dẫn của nhà sản xuất bơm, mục bảo dưỡng')}
        value={source}
        onChangeText={setSource}
        maxLength={PLAN_SOURCE_MAX_LENGTH}
        error={errors.source ? t(errors.source) : null}
        editable={!savePlan.isPending}
      />
      <TextField
        isOnSurface
        showsTitle
        label={t('Ghi chú')}
        placeholder={t('Không bắt buộc')}
        value={note}
        onChangeText={setNote}
        maxLength={PLAN_NOTE_MAX_LENGTH}
        multiline
        editable={!savePlan.isPending}
      />
      <FormMessage message={saveError} />
      <View style={styles.actions}>
        <Button label={t('Huỷ')} variant="outline" onPress={close} disabled={savePlan.isPending} style={styles.flex} />
        <Button
          label={isEditing ? t('Lưu') : t('Tạo kế hoạch')}
          onPress={submit}
          loading={savePlan.isPending}
          style={styles.flex}
        />
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  field: { gap: Spacing.sm },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  flex: { flex: 1 },
  addButton: { alignSelf: 'flex-start' },
  actions: { flexDirection: 'row', gap: Spacing.sm },
})
