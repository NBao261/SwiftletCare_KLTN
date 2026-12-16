import { useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { HouseIcon, PlusIcon } from 'phosphor-react-native'
import { getHouseLocationCaption, HouseLocationContent } from '@/components/farm/settings/HouseLocationSection'
import { SettingsActionBar } from '@/components/farm/settings/SettingsActionBar'
import { SettingsEditActions } from '@/components/farm/settings/SettingsEditActions'
import { SettingsMetaGrid } from '@/components/farm/settings/SettingsMetaGrid'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsTable } from '@/components/farm/settings/SettingsTable'
import { buildZoneChanges, type ZoneDraft } from '@/components/farm/settings/ZoneInfoSection'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useCameraNodes } from '@/hooks/device/useCameraNodes'
import { useSensorNodes } from '@/hooks/device/useSensorNodes'
import { useDeleteHouse } from '@/hooks/farm/useDeleteHouse'
import { useFarmDetail } from '@/hooks/farm/useFarmDetail'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { useUpdateHouse } from '@/hooks/farm/useUpdateHouse'
import { useUpdateZone } from '@/hooks/farm/useUpdateZone'
import { useConfirmDeleteZone } from '@/hooks/farm/useConfirmDeleteZone'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import type { Coordinates, House, Zone } from '@/types'
import { getStructureErrorMessage } from '@/utils/apiError.utils'
import { getHouseTechnicianNames } from '@/utils/farm.utils'
import { canPerform } from '@/utils/permission.utils'
import {
  findDuplicateNames,
  getZoneFloorRule,
  HOUSE_FLOOR_RULE,
  NAME_MAX_LENGTH,
  normalizeName,
  parseNumberInput,
  validateName,
  validateNumber,
} from '@/utils/settingsValidation.utils'
import { t } from '@/utils/i18n.utils'

// Xuất ra để trang Thông tin nhà mở sẵn mục này
export const HOUSE_INFO_SECTION_ID = 'house-info'
const SECTION_ID = HOUSE_INFO_SECTION_ID

interface HouseInfoSectionProps {
  house: House
  zones: Zone[]
  // Tên các nhà khác của farm: không cho đổi sang tên đã có
  otherHouseNames: string[]
  editor: SectionEditor
  onSaved: (message: string) => void
  // Xoá xong: trang cài đặt của nhà không còn, màn gọi điều hướng về danh sách nhà
  onDeleted: () => void
  // Truyền (kể cả null) thì khung có thêm phần "Vị trí nhà yến" ngay dưới danh sách khu vực — chủ trại gộp hai mục vào một khung
  // (user, 05/12/2026); không truyền thì vị trí là mục riêng (chuyên gia)
  farmCoordinates?: Coordinates | null
  // Có quyền tạo khu vực thì truyền: nút "+ Thêm khu vực" dưới danh sách khu vực (trang Thông tin nhà của chủ trại)
  onAddZone?: () => void
  // Có quyền xoá khu vực thì truyền: lúc sửa, mỗi khu vực có nút xoá; xoá xong gọi với câu báo
  onZoneDeleted?: (message: string) => void
}

// Bản nháp của mục: mỗi ô giữ nguyên chữ người dùng gõ
interface HouseDraft {
  name: string
  floors: string
  description: string
}

// Trường đã đổi so với nhà đang lưu, để Cập nhật chỉ gửi những trường đó
function buildHouseChanges(house: House, draft: HouseDraft) {
  const floors = parseNumberInput(draft.floors)
  return {
    ...(draft.name.trim() !== house.name ? { name: draft.name.trim() } : {}),
    ...(floors !== null && floors !== house.floors ? { floors } : {}),
    ...(draft.description.trim() !== (house.description ?? '') ? { description: draft.description.trim() } : {}),
  }
}

// Đường kẻ mảnh giữa ba phần của khung: thông tin nhà · khu vực · vị trí
function SectionDivider() {
  const palette = usePalette()
  return <View style={[styles.divider, { backgroundColor: palette.divider }]} />
}

// Phần "Vị trí nhà yến" trong khung: chỉ xem (backend chưa lưu toạ độ riêng của nhà), cả lúc đang sửa
function HouseLocationBlock({ farmCoordinates }: { farmCoordinates: Coordinates | null }) {
  const palette = usePalette()
  return (
    <View style={styles.location}>
      <View>
        <Text variant="body" weight="semiBold">
          {t('Vị trí nhà yến')}
        </Text>
        <Text variant="small" color={palette.textSecondary}>
          {getHouseLocationCaption(farmCoordinates)}
        </Text>
      </View>
      <HouseLocationContent farmCoordinates={farmCoordinates} />
    </View>
  )
}

function toZoneDraft(zone: Zone): ZoneDraft {
  return { name: zone.name, floor: zone.floor ? String(zone.floor) : '' }
}

// Phần đang sửa (user, 05/12/2026): tên, số tầng, mô tả của nhà và tên, tầng của từng khu vực trong cùng một form; vị trí chỉ xem.
// Cập nhật chỉ gửi trường đã đổi (PUT /farms/houses/{houseId}, PUT /farms/zones/{zoneId})
function HouseInfoEditor({
  house,
  zones,
  otherHouseNames,
  editor,
  onSaved,
  farmCoordinates,
  onZoneDeleted,
}: HouseInfoSectionProps) {
  const palette = usePalette()
  const deleteZone = useConfirmDeleteZone()
  // Khu vực còn Bộ điều khiển đang dùng thì backend không cho xoá (409): khoá nút và nói lý do, như web
  const sensorNodesQuery = useSensorNodes()
  const zoneIdsWithController = new Set((sensorNodesQuery.data?.data ?? []).map(node => node.zone_id))
  const updateHouse = useUpdateHouse()
  const updateZone = useUpdateZone()
  const [draft, setDraft] = useState<HouseDraft>({
    name: house.name,
    floors: house.floors ? String(house.floors) : '',
    description: house.description ?? '',
  })
  const [zoneDrafts, setZoneDrafts] = useState<Record<string, ZoneDraft>>(() =>
    Object.fromEntries(zones.map(zone => [zone._id, toZoneDraft(zone)])),
  )
  const [isSaving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Khu vực thêm sau khi mở form thì lấy giá trị đang lưu
  const getZoneDraft = (zone: Zone, drafts: Record<string, ZoneDraft> = zoneDrafts) => drafts[zone._id] ?? toZoneDraft(zone)

  const nameError = validateName(draft.name, otherHouseNames, t('Trang trại đã có nhà tên này'))
  const floorsValue = parseNumberInput(draft.floors)
  // Tầng của khu vực tính theo số tầng nhà đang nhập
  const zoneFloorRule = getZoneFloorRule(floorsValue ?? house.floors)
  const duplicateZoneNames = findDuplicateNames(zones.map(zone => getZoneDraft(zone).name))
  const zoneErrors = new Map(
    zones.map(zone => {
      const zoneDraft = getZoneDraft(zone)
      const zoneNameError =
        validateName(zoneDraft.name) ??
        (duplicateZoneNames.has(normalizeName(zoneDraft.name)) ? t('Nhà đã có khu vực tên này') : null)
      return [zone._id, { name: zoneNameError, floor: validateNumber(zoneDraft.floor, zoneFloorRule) }]
    }),
  )
  const highestZoneFloor = zones.reduce(
    (highest, zone) => Math.max(highest, parseNumberInput(getZoneDraft(zone).floor) ?? zone.floor ?? 0),
    0,
  )
  const floorsError =
    validateNumber(draft.floors, HOUSE_FLOOR_RULE) ??
    (floorsValue !== null && floorsValue < highestZoneFloor
      ? t('Nhà đang có khu vực ở tầng {floor}', { floor: highestZoneFloor })
      : null)
  const hasZoneError = [...zoneErrors.values()].some(error => error.name || error.floor)

  const getChanges = (nextDraft: HouseDraft, nextZoneDrafts: Record<string, ZoneDraft>) => ({
    house: buildHouseChanges(house, nextDraft),
    zones: zones.flatMap(zone => {
      const payload = buildZoneChanges(zone, getZoneDraft(zone, nextZoneDrafts))
      return Object.keys(payload).length > 0 ? [{ zoneId: zone._id, payload }] : []
    }),
  })
  const changes = getChanges(draft, zoneDrafts)
  const hasHouseChanges = Object.keys(changes.house).length > 0
  const isChanged = hasHouseChanges || changes.zones.length > 0

  // Mỗi lần gõ báo trang cài đặt còn thay đổi chưa lưu hay không (hỏi trước khi rời mục)
  const reportDirty = (nextDraft: HouseDraft, nextZoneDrafts: Record<string, ZoneDraft>) => {
    const next = getChanges(nextDraft, nextZoneDrafts)
    editor.setDirty(Object.keys(next.house).length > 0 || next.zones.length > 0)
  }
  const change = (field: keyof HouseDraft) => (text: string) => {
    const next = { ...draft, [field]: text }
    setDraft(next)
    reportDirty(next, zoneDrafts)
  }
  const changeZone = (zone: Zone, field: keyof ZoneDraft) => (text: string) => {
    const next = { ...zoneDrafts, [zone._id]: { ...getZoneDraft(zone), [field]: text } }
    setZoneDrafts(next)
    reportDirty(draft, next)
  }

  // Lưu lần lượt: tăng số tầng nhà thì lưu nhà trước rồi tới khu vực, giảm thì hạ tầng khu vực trước — backend chặn khu vực ở tầng
  // cao hơn số tầng nhà
  const save = async () => {
    setSaving(true)
    setSaveError(null)
    const isHouseFirst = floorsValue === null || floorsValue >= (house.floors ?? 0)
    const saveHouse = () => updateHouse.mutateAsync({ houseId: house._id, payload: changes.house })
    let failedTarget: 'house' | 'zone' = 'house'
    try {
      if (hasHouseChanges && isHouseFirst) await saveHouse()
      failedTarget = 'zone'
      for (const zoneChange of changes.zones) await updateZone.mutateAsync(zoneChange)
      failedTarget = 'house'
      if (hasHouseChanges && !isHouseFirst) await saveHouse()
      editor.finishEditing()
      onSaved(t('Đã lưu thông tin nhà'))
    } catch (error) {
      setSaveError(getStructureErrorMessage(error, failedTarget))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SettingsMetaGrid
        items={[
          {
            label: t('Tên nhà'),
            input: {
              value: draft.name,
              onChangeText: change('name'),
              label: t('Tên nhà'),
              keyboardType: 'default',
              autoCapitalize: 'sentences',
              maxLength: NAME_MAX_LENGTH,
            },
            error: nameError,
            isFullWidth: true,
          },
          {
            label: t('Số tầng'),
            input: {
              value: draft.floors,
              onChangeText: change('floors'),
              label: t('Số tầng'),
              keyboardType: 'number-pad',
            },
            error: floorsError,
          },
          {
            label: t('Mô tả'),
            input: {
              value: draft.description,
              onChangeText: change('description'),
              label: t('Mô tả'),
              keyboardType: 'default',
              autoCapitalize: 'sentences',
              multiline: true,
            },
            isFullWidth: true,
          },
        ]}
      />
      <SectionDivider />
      <Text variant="body" weight="semiBold">
        {t('Khu vực đã tạo')}
      </Text>
      {zones.length === 0 ? (
        <Text variant="small" color={palette.textSecondary}>
          {t('Nhà chưa có khu vực')}
        </Text>
      ) : (
        zones.map(zone => {
          const zoneDraft = getZoneDraft(zone)
          const errors = zoneErrors.get(zone._id)
          return (
            <View key={zone._id} style={styles.zoneRow}>
              <SettingsMetaGrid
                items={[
                  {
                    label: t('Tên khu vực'),
                    input: {
                      value: zoneDraft.name,
                      onChangeText: changeZone(zone, 'name'),
                      label: t('Tên khu vực {zone}', { zone: zone.name }),
                      keyboardType: 'default',
                      autoCapitalize: 'sentences',
                      maxLength: NAME_MAX_LENGTH,
                    },
                    error: errors?.name,
                  },
                  {
                    label: t('Tầng số'),
                    input: {
                      value: zoneDraft.floor,
                      onChangeText: changeZone(zone, 'floor'),
                      label: t('Tầng số của {zone}', { zone: zone.name }),
                      keyboardType: 'number-pad',
                    },
                    error: errors?.floor,
                  },
                ]}
              />
              {onZoneDeleted && zoneIdsWithController.has(zone._id) && (
                <Text variant="small" color={palette.textSecondary} style={styles.end}>
                  {t('Khu vực còn bộ điều khiển. Gỡ thiết bị trước khi xoá')}
                </Text>
              )}
              {onZoneDeleted && !zoneIdsWithController.has(zone._id) && (
                <Button
                  label={t('Xoá khu vực')}
                  variant="link"
                  size="sm"
                  color={palette.alert}
                  onPress={() => deleteZone.confirmDelete(zone, onZoneDeleted)}
                  loading={deleteZone.deletingZoneId === zone._id}
                  style={styles.end}
                />
              )}
            </View>
          )
        })
      )}
      {farmCoordinates !== undefined && (
        <>
          <SectionDivider />
          <HouseLocationBlock farmCoordinates={farmCoordinates} />
        </>
      )}
      <SettingsEditActions
        onSave={save}
        onCancel={editor.cancelEditing}
        isSaving={isSaving}
        isSaveDisabled={!isChanged || Boolean(nameError || floorsError) || hasZoneError}
        error={saveError}
      />
    </>
  )
}

// Mục "Thông tin nhà" (FARM-FR-002): tên, số tầng, mô tả, kỹ thuật viên phụ trách (giao, đổi người ở web) và danh sách khu vực;
// có farmCoordinates thì thêm vị trí nhà yến, ba phần cách nhau bằng đường kẻ. Chủ trại bấm "Sửa" để đổi tên, số tầng, mô tả của nhà và
// tên, tầng của các khu vực trong cùng một form; có nút xoá nhà ở cuối mục
export function HouseInfoSection(props: HouseInfoSectionProps) {
  const { house, zones, editor, onDeleted, farmCoordinates } = props
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const deleteHouse = useDeleteHouse()
  const isEditing = editor.isEditing(SECTION_ID)
  const canEdit = canPerform(user, 'editHouse')
  const canDelete = canPerform(user, 'deleteHouse')
  // Nhà còn thiết bị đang dùng thì backend không cho xoá (409 HAS_ACTIVE_DEVICES): khoá nút và nói lý do, như web
  const sensorNodesQuery = useSensorNodes()
  const cameraNodesQuery = useCameraNodes()
  const zoneIds = new Set(zones.map(zone => zone._id))
  const activeDeviceCount =
    (sensorNodesQuery.data?.data ?? []).filter(node => zoneIds.has(node.zone_id)).length +
    (cameraNodesQuery.data?.data ?? []).filter(camera => camera.house_id === house._id).length
  const canViewTechnicians = canPerform(user, 'viewHouseTechnicians')
  const farmQuery = useFarmDetail(canViewTechnicians ? house.farm_id : '')
  const technicians = getHouseTechnicianNames(house, farmQuery.data?.data.members ?? [])
  const technicianText = technicians
    .map(technician => (technician.isPrimary ? t('{name} (chính)', { name: technician.name }) : technician.name))
    .join(', ')

  const confirmDelete = () =>
    NativeAlert.alert(
      t('Xoá nhà?'),
      t(
        '{house} và các khu vực của nhà sẽ bị ẩn; dữ liệu cũ vẫn được giữ. Cảnh báo chưa xử lý được đóng, phiếu công việc chưa xong bị huỷ.',
        { house: house.name },
      ),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Xoá'),
          style: 'destructive',
          // mutateAsync chứ không mutate: xoá xong, danh sách nhà tải lại làm mục này rời màn trước khi callback của mutate kịp chạy,
          // nên màn đứng ở "Không tìm thấy nhà yến"; promise vẫn trả về dù mục đã rời màn
          onPress: () =>
            deleteHouse
              .mutateAsync(house._id)
              .then(onDeleted, error => NativeAlert.alert(t('Không xoá được'), getStructureErrorMessage(error, 'house'))),
        },
      ],
    )

  return (
    <SettingsSection
      icon={HouseIcon}
      title={t('Thông tin nhà')}
      subtitle={house.name}
      scopeLabel={t('Nhà')}
      isExpanded={editor.isExpanded(SECTION_ID)}
      onToggle={() => editor.toggle(SECTION_ID)}
      onEdit={canEdit ? () => editor.startEditing(SECTION_ID) : undefined}
      isEditing={isEditing}
    >
      {isEditing ? (
        <HouseInfoEditor {...props} />
      ) : (
        <>
          <SettingsMetaGrid
            items={[
              { label: t('Tên nhà'), value: house.name },
              { label: t('Số tầng'), value: house.floors ? String(house.floors) : undefined },
              ...(canViewTechnicians
                ? [
                    {
                      label: t('Kỹ thuật viên phụ trách'),
                      // Đang tải hoặc tải lỗi thành viên farm thì "_" để không báo nhầm là chưa giao
                      value:
                        farmQuery.isLoading || farmQuery.isError
                          ? undefined
                          : technicianText || t('Chưa giao, chủ trại tự xử lý'),
                      isFullWidth: true,
                    },
                  ]
                : []),
              ...(house.description ? [{ label: t('Mô tả'), value: house.description, isFullWidth: true }] : []),
            ]}
          />
          {/* Đường kẻ chỉ ở khung gộp ba phần của chủ trại; mục của chuyên gia giữ như cũ */}
          {farmCoordinates !== undefined && <SectionDivider />}
          <SettingsTable
            columns={[
              { label: t('Khu vực đã tạo'), flex: 2 },
              { label: t('Tầng số'), align: 'right' },
            ]}
            rows={zones.map(zone => ({
              id: zone._id,
              cells: [{ text: zone.name }, { text: zone.floor ? String(zone.floor) : '_' }],
              accessibilityLabel: t('{zone}, tầng số {floor}', { zone: zone.name, floor: zone.floor }),
            }))}
            emptyText={t('Nhà chưa có khu vực')}
          />
          <SettingsActionBar label={t('Số khu vực đã tạo')} value={String(zones.length)} />
          {props.onAddZone && (
            <Button label={t('Thêm khu vực')} variant="outline" size="sm" trailingIcon={PlusIcon} onPress={props.onAddZone} />
          )}
          {farmCoordinates !== undefined && (
            <>
              <SectionDivider />
              <HouseLocationBlock farmCoordinates={farmCoordinates} />
            </>
          )}
          {canDelete && activeDeviceCount > 0 && (
            <Text variant="small" color={palette.textSecondary} style={styles.center}>
              {t('Nhà còn {count} thiết bị đang dùng. Gỡ các thiết bị trước khi xoá nhà', { count: activeDeviceCount })}
            </Text>
          )}
          {canDelete && (
            <Button
              label={t('Xoá nhà')}
              variant="link"
              color={palette.alert}
              onPress={confirmDelete}
              loading={deleteHouse.isPending}
              disabled={activeDeviceCount > 0}
              style={styles.center}
            />
          )}
        </>
      )}
    </SettingsSection>
  )
}

const styles = StyleSheet.create({
  center: { alignSelf: 'center' },
  location: { gap: Spacing.sm },
  zoneRow: { gap: Spacing.xs },
  end: { alignSelf: 'flex-end' },
  divider: { height: BorderWidth.hairline * 2 },
})
