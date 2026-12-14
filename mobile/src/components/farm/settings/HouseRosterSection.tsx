import { useState } from 'react'
import { Alert } from 'react-native'
import { CalendarDotsIcon } from 'phosphor-react-native'
import { RosterShiftSheet } from '@/components/farm/settings/RosterShiftSheet'
import { SettingsList, SettingsListRow } from '@/components/farm/settings/SettingsListRow'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useUpdateHouseRoster } from '@/hooks/farm/useUpdateHouseRoster'
import { usePalette } from '@/hooks/theme/usePalette'
import type { House, RosterShift } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getHouseTechnicianRows } from '@/utils/houseTechnician.utils'
import { formatShiftHours, getRosterDayLabel, getRosterRoleLabel, ROSTER_WEEKDAYS } from '@/utils/roster.utils'
import { t } from '@/utils/i18n.utils'

// Mục này không sửa tại chỗ (mỗi ca lưu ngay trong bảng ca) nên chỉ cần id mở / thu riêng
const SECTION_ID = 'house-roster'

interface HouseRosterSectionProps {
  house: House
  editor: SectionEditor
  onMessage: (message: string) => void
}

// Lỗi khi lưu lịch: ca chồng giờ hay giờ sai (400), người trong ca không còn được giao nhà (409)
function getRosterErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    400: t('Ca chồng giờ với ca khác cùng vai, hoặc giờ không hợp lệ'),
    403: t('Chỉ chủ trại của farm mới xếp được lịch trực'),
    409: t('Người trong ca không còn được giao nhà này. Tải lại để xem.'),
  })
}

// Các ngày của ca, thứ Hai trước: "T2, T4, T6"
function formatShiftDays(shift: RosterShift): string {
  return ROSTER_WEEKDAYS.filter(day => shift.weekdays.includes(day))
    .map(getRosterDayLabel)
    .join(', ')
}

/** Mục "Lịch trực" ở tab Nhà của Cài đặt nhà (AUTH-FR-014), như tab Ca trực ở trang nhà của web: mỗi ca một dòng (người, vai,
 * ngày, giờ), chạm để sửa hay xoá, "Thêm ca". Cảnh báo của nhà tới thợ đang trực; nhà chưa có lịch thì tới thợ chính
 * (ALERT-FR-017), phiếu lắp đặt cũng giao cho thợ đang trực. Mỗi lần lưu gửi cả lịch (PUT …/roster thay toàn bộ) */
export function HouseRosterSection({ house, editor, onMessage }: HouseRosterSectionProps) {
  const palette = usePalette()
  const farmQuery = useFarmDetail(house.farm_id)
  const updateRoster = useUpdateHouseRoster()
  // null = đóng; 'new' = thêm ca; số = vị trí ca đang sửa
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [sheetKey, setSheetKey] = useState(0)
  const shifts = house.roster ?? []
  const technicians = getHouseTechnicianRows(farmQuery.data?.data.members ?? [], house)
  const assigned = technicians.filter(row => row.isAssigned)
  const nameById = new Map(technicians.map(row => [row.userId, row.name]))

  const open = (target: number | 'new') => {
    updateRoster.reset()
    setSheetKey(key => key + 1)
    setEditing(target)
  }

  const save = (nextShifts: RosterShift[], doneText: string) =>
    updateRoster.mutate(
      { farmId: house.farm_id, houseId: house._id, shifts: nextShifts },
      {
        onSuccess: () => {
          setEditing(null)
          onMessage(doneText)
        },
      },
    )

  const editingIndex = typeof editing === 'number' ? editing : null

  const confirmDelete = (index: number) =>
    Alert.alert(t('Xoá ca trực'), t('Xoá ca này khỏi lịch trực của nhà?'), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Xoá'),
        style: 'destructive',
        onPress: () =>
          save(
            shifts.filter((_, shiftIndex) => shiftIndex !== index),
            t('Đã xoá ca trực'),
          ),
      },
    ])

  return (
    <>
      <SettingsSection
        icon={CalendarDotsIcon}
        title={t('Lịch trực')}
        subtitle={shifts.length > 0 ? t('{count} ca mỗi tuần', { count: shifts.length }) : t('Chưa xếp ca')}
        scopeLabel={t('Nhà')}
        isExpanded={editor.isExpanded(SECTION_ID)}
        onToggle={() => editor.toggle(SECTION_ID)}
      >
        <Text variant="small" color={palette.textSecondary}>
          {t('Cảnh báo và phiếu lắp đặt của nhà tới kỹ thuật viên đang trực; nhà chưa có lịch thì tới thợ chính.')}
        </Text>
        <SettingsList isEmpty={shifts.length === 0} emptyText={t('Chưa xếp ca nào')}>
          {shifts.map((shift, index) => (
            <SettingsListRow
              key={`${shift.technician_id}-${shift.role}-${shift.start}-${index}`}
              title={nameById.get(shift.technician_id) ?? '_'}
              trailing={getRosterRoleLabel(shift.role)}
              caption={`${formatShiftDays(shift)} · ${formatShiftHours(shift)}`}
              hasDivider={index > 0}
              onPress={() => open(index)}
            />
          ))}
        </SettingsList>
        {assigned.length === 0 ? (
          <Text variant="small" color={palette.textSecondary}>
            {t('Giao kỹ thuật viên cho nhà ở trang Thông tin nhà (⚙ trên thẻ nhà) trước khi xếp ca.')}
          </Text>
        ) : (
          <Button label={t('Thêm ca')} variant="outline" size="sm" onPress={() => open('new')} />
        )}
      </SettingsSection>
      {editing !== null && (
        <RosterShiftSheet
          key={`shift-${sheetKey}`}
          technicians={assigned}
          shifts={shifts}
          editingIndex={editingIndex}
          isSubmitting={updateRoster.isPending}
          error={updateRoster.error ? getRosterErrorMessage(updateRoster.error) : null}
          onSubmit={shift =>
            save(
              editingIndex === null ? [...shifts, shift] : shifts.map((item, index) => (index === editingIndex ? shift : item)),
              editingIndex === null ? t('Đã thêm ca trực') : t('Đã lưu ca trực'),
            )
          }
          onDelete={editingIndex === null ? undefined : () => confirmDelete(editingIndex)}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
