import { useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { UsersThreeIcon } from 'phosphor-react-native'
import { SettingsList } from '@/components/farm/settings/SettingsListRow'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { InviteMemberSheet } from '@/components/profile/InviteMemberSheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import { useSetHouseTechnician } from '@/hooks/farm/useSetHouseTechnician'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { House } from '@/types'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { getHouseTechnicianRows, type HouseTechnicianRow } from '@/utils/houseTechnician.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Mục này không sửa tại chỗ (mỗi nút gửi ngay) nên chỉ cần id mở / thu riêng
const SECTION_ID = 'house-technicians'
const SKELETON_HEIGHT = 56

interface HouseTechniciansSectionProps {
  house: House
  editor: SectionEditor
  onMessage: (message: string) => void
}

// Lỗi khi giao, bỏ giao, đổi thợ chính
function getAssignErrorMessage(error: unknown): string {
  return getSettingsErrorMessage(error, {
    403: t('Chỉ chủ trại của farm mới giao được kỹ thuật viên'),
    409: t('Người này không còn là kỹ thuật viên của farm. Tải lại để xem.'),
  })
}

/** Mục "Kỹ thuật viên" ở trang Thông tin nhà, ⚙ trên thẻ nhà (AUTH-FR-013, user 10/12/2026), như nhóm Kỹ thuật viên ở trang nhà của web: mỗi kỹ thuật
 * viên của farm một dòng — Giao / Gỡ, Đặt thợ chính (mỗi nhà một thợ chính). Chưa được giao thì kỹ thuật viên không thấy nhà,
 * không nhận cảnh báo và phiếu của nhà. Chủ chính mời thêm kỹ thuật viên ngay tại đây, nhận lời xong là được giao nhà này */
export function HouseTechniciansSection({ house, editor, onMessage }: HouseTechniciansSectionProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const farmQuery = useFarmDetail(house.farm_id)
  const farm = farmQuery.data?.data
  const setTechnician = useSetHouseTechnician()
  const [isInviteOpen, setInviteOpen] = useState(false)
  const [inviteKey, setInviteKey] = useState(0)
  const rows = farm ? getHouseTechnicianRows(farm.members, house) : []
  const assignedCount = rows.filter(row => row.isAssigned).length
  const primary = rows.find(row => row.isPrimary)
  const canInvite = canPerform(user, 'manageFarmMembers', { isPrimaryOwner: Boolean(farm && user && farm.owner_id === user._id) })
  const pendingUserId = setTechnician.isPending ? setTechnician.variables?.userId : undefined

  const save = (row: HouseTechnicianRow, isAssigned: boolean, isPrimary: boolean, doneText: string) =>
    setTechnician.mutate(
      { houseId: house._id, userId: row.userId, isAssigned, isPrimary },
      { onSuccess: () => onMessage(doneText), onError: error => onMessage(getAssignErrorMessage(error)) },
    )

  // Bỏ giao là thao tác huỷ: hỏi trước, nói rõ phiếu và số ca trực của người đó sẽ mất (backend xoá luôn các ca), như web
  const confirmUnassign = (row: HouseTechnicianRow) => {
    const lostShiftCount = (house.roster ?? []).filter(shift => shift.technician_id === row.userId).length
    Alert.alert(
      t('Bỏ giao kỹ thuật viên'),
      lostShiftCount > 0
        ? t(
            'Bỏ giao {name} khỏi {house}? Phiếu đang mở của người này ở nhà chuyển cho chủ trại, {count} ca trực của người này ở nhà bị xoá. Giao lại cũng không có lại ca.',
            { name: row.name, house: house.name, count: lostShiftCount },
          )
        : t('Bỏ giao {name} khỏi {house}? Phiếu đang mở của người này ở nhà chuyển cho chủ trại.', {
            name: row.name,
            house: house.name,
          }),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Gỡ'),
          style: 'destructive',
          onPress: () => save(row, false, false, t('Đã bỏ giao {name}', { name: row.name })),
        },
      ],
    )
  }

  const renderRow = (row: HouseTechnicianRow, index: number) => {
    const isPending = pendingUserId === row.userId
    const status = row.isPrimary ? t('Thợ chính') : row.isAssigned ? t('Được giao') : t('Chưa giao nhà này')
    return (
      <View
        key={row.userId}
        style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
      >
        <View style={styles.texts}>
          <Text variant="body" weight="semiBold" numberOfLines={1}>
            {row.name}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {status}
          </Text>
        </View>
        <View style={styles.actions}>
          {row.isAssigned && !row.isPrimary && (
            <Button
              label={t('Đặt thợ chính')}
              variant="link"
              size="sm"
              disabled={setTechnician.isPending}
              onPress={() => save(row, true, true, t('{name} là thợ chính của nhà', { name: row.name }))}
            />
          )}
          {/* Bỏ chọn thợ chính đang có thì nhà không còn thợ chính, như web */}
          {row.isPrimary && (
            <Button
              label={t('Bỏ thợ chính')}
              variant="link"
              size="sm"
              disabled={setTechnician.isPending}
              onPress={() => save(row, true, false, t('Nhà không còn thợ chính'))}
            />
          )}
          {row.isAssigned ? (
            <Button
              label={t('Gỡ')}
              variant="outline"
              size="sm"
              // Viền đỏ báo thao tác huỷ, cùng màu đỏ của nút xoá thông báo (deviceError)
              style={{ borderColor: palette.deviceError }}
              loading={isPending}
              disabled={setTechnician.isPending}
              onPress={() => confirmUnassign(row)}
            />
          ) : (
            <Button
              label={t('Giao nhà này')}
              variant="secondary"
              size="sm"
              loading={isPending}
              disabled={setTechnician.isPending}
              // Giao nhà không tự đặt thợ chính, như web: chủ trại chọn thợ chính riêng
              onPress={() => save(row, true, false, t('Đã giao {name}', { name: row.name }))}
            />
          )}
        </View>
      </View>
    )
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.md} />
    if (farmQuery.isError || !farm) {
      return (
        <>
          <Text variant="small" color={palette.textSecondary}>
            {t('Không tải được danh sách thành viên')}
          </Text>
          <Button variant="outline" size="sm" label={t('Thử lại')} onPress={() => farmQuery.refetch()} />
        </>
      )
    }
    return (
      <>
        <Text variant="small" color={palette.textSecondary}>
          {t('Kỹ thuật viên chỉ thấy và làm việc ở nhà được giao: nhận cảnh báo, phiếu công việc, nhận máy lắp đặt.')}
        </Text>
        <SettingsList isEmpty={rows.length === 0} emptyText={t('Farm chưa có kỹ thuật viên.')}>
          {rows.map(renderRow)}
        </SettingsList>
        {canInvite && (
          <Button
            label={t('Mời kỹ thuật viên')}
            variant="outline"
            size="sm"
            onPress={() => {
              setInviteKey(key => key + 1)
              setInviteOpen(true)
            }}
          />
        )}
      </>
    )
  }

  const subtitle =
    assignedCount === 0
      ? t('Chưa giao ai')
      : primary
        ? t('{count} người · thợ chính {name}', { count: assignedCount, name: primary.name })
        : t('{count} người · chưa có thợ chính', { count: assignedCount })

  return (
    <>
      <SettingsSection
        icon={UsersThreeIcon}
        title={t('Kỹ thuật viên')}
        subtitle={farm ? subtitle : undefined}
        scopeLabel={t('Nhà')}
        isExpanded={editor.isExpanded(SECTION_ID)}
        onToggle={() => editor.toggle(SECTION_ID)}
      >
        {renderBody()}
      </SettingsSection>
      {farm && (
        <InviteMemberSheet
          key={`invite-${inviteKey}`}
          visible={isInviteOpen}
          farmId={farm._id}
          farmName={farm.name}
          defaultRole="FARM_TECHNICIAN"
          house={{ _id: house._id, name: house.name }}
          onInvited={email => {
            setInviteOpen(false)
            onMessage(t('Đã gửi lời mời tới {email}', { email }))
          }}
          onClose={() => setInviteOpen(false)}
        />
      )}
    </>
  )
}

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing.sm, gap: Spacing.xs },
  texts: { gap: Spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: Spacing.sm },
})
