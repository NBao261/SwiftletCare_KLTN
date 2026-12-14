import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { ChoiceChip } from '@/components/ui/choice-chip'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TimeField } from '@/components/ui/time-field'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { RosterShift } from '@/types'
import type { HouseTechnicianRow } from '@/utils/houseTechnician.utils'
import {
  ROSTER_WEEKDAYS,
  getRosterDayLabel,
  getRosterRoleLabel,
  getShiftDraftError,
  hasOverlappingShift,
  isOvernightShift,
} from '@/utils/roster.utils'
import { isCompleteTime } from '@/utils/timeInput.utils'
import { t } from '@/utils/i18n.utils'

const ROLES: readonly RosterShift['role'][] = ['PRIMARY', 'BACKUP']

interface RosterShiftSheetProps {
  // Kỹ thuật viên đang được giao nhà: chỉ họ được xếp ca (backend trả 409 với người khác)
  technicians: HouseTechnicianRow[]
  // Cả lịch hiện tại, để kiểm ca chồng giờ
  shifts: RosterShift[]
  // Vị trí ca đang sửa trong lịch; null là thêm ca mới
  editingIndex: number | null
  isSubmitting: boolean
  error: string | null
  onSubmit: (shift: RosterShift) => void
  onDelete?: () => void
  onClose: () => void
}

/** Bảng thêm hoặc sửa một ca trực của nhà (AUTH-FR-014), như form ca ở trang nhà của web: kỹ thuật viên, vai trực chính / phụ,
 * các ngày trong tuần, giờ bắt đầu và kết thúc theo giờ Việt Nam (kết thúc trước bắt đầu là ca qua đêm). Ca cùng vai không được
 * chồng giờ. Mount mỗi lần mở nên bản nháp luôn bắt đầu từ ca đang sửa */
export function RosterShiftSheet({
  technicians,
  shifts,
  editingIndex,
  isSubmitting,
  error,
  onSubmit,
  onDelete,
  onClose,
}: RosterShiftSheetProps) {
  const palette = usePalette()
  const editing = editingIndex === null ? null : shifts[editingIndex]
  const [draft, setDraft] = useState<RosterShift>(
    editing ?? {
      technician_id: technicians.length === 1 ? technicians[0].userId : '',
      // Ca mới mặc định là ca chính, như web; người dùng đổi sang dự phòng nếu cần
      role: 'PRIMARY',
      weekdays: [],
      start: '',
      end: '',
    },
  )
  const [formError, setFormError] = useState<string | null>(null)

  const update = (patch: Partial<RosterShift>) => {
    setDraft(current => ({ ...current, ...patch }))
    setFormError(null)
  }

  const toggleDay = (day: number) =>
    update({ weekdays: draft.weekdays.includes(day) ? draft.weekdays.filter(item => item !== day) : [...draft.weekdays, day] })

  const submit = () => {
    const draftError = getShiftDraftError(draft)
    if (draftError) {
      setFormError(draftError)
      return
    }
    if (hasOverlappingShift(shifts, draft, editingIndex)) {
      setFormError(t('Ca này chồng giờ với một ca {role} khác của nhà', { role: getRosterRoleLabel(draft.role).toLowerCase() }))
      return
    }
    onSubmit({ ...draft, weekdays: [...draft.weekdays].sort((first, second) => first - second) })
  }

  const isOvernight = isCompleteTime(draft.start) && isCompleteTime(draft.end) && isOvernightShift(draft)

  return (
    <BottomSheet visible onClose={onClose}>
      <Text variant="heading">{editing ? t('Sửa ca trực') : t('Thêm ca trực')}</Text>
      <View style={styles.block}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Kỹ thuật viên')}
        </Text>
        <ChoiceChips<string>
          options={technicians.map(row => ({ id: row.userId, label: row.name }))}
          selectedId={draft.technician_id || null}
          onSelect={technicianId => update({ technician_id: technicianId })}
          placement="card"
          accessibilityLabel={t('Kỹ thuật viên')}
        />
      </View>
      <View style={styles.block}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Vai trực')}
        </Text>
        <ChoiceChips<RosterShift['role']>
          options={ROLES.map(role => ({ id: role, label: getRosterRoleLabel(role) }))}
          selectedId={draft.role}
          onSelect={role => update({ role })}
          placement="card"
          accessibilityLabel={t('Vai trực')}
        />
      </View>
      <View style={styles.block}>
        <Text variant="small" color={palette.textSecondary}>
          {t('Ngày trong tuần')}
        </Text>
        <View style={styles.days}>
          {ROSTER_WEEKDAYS.map(day => (
            <ChoiceChip
              key={day}
              label={getRosterDayLabel(day)}
              isSelected={draft.weekdays.includes(day)}
              onPress={() => toggleDay(day)}
              placement="card"
            />
          ))}
        </View>
      </View>
      <TimeField label={t('Bắt đầu')} value={draft.start} onChange={start => update({ start })} />
      <TimeField label={t('Kết thúc')} value={draft.end} onChange={end => update({ end })} />
      {isOvernight && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Ca qua đêm: kết thúc vào sáng hôm sau, tính cho ngày bắt đầu.')}
        </Text>
      )}
      <FormMessage message={formError ?? error} />
      <Button label={t('Lưu ca')} onPress={submit} loading={isSubmitting} />
      {onDelete && <Button label={t('Xoá ca')} variant="link" onPress={onDelete} disabled={isSubmitting} style={styles.center} />}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  center: { alignSelf: 'center' },
})
