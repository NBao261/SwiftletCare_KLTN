import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  ArrowCounterClockwiseIcon,
  ArrowsLeftRightIcon,
  CpuIcon,
  GearSixIcon,
  InfoIcon,
  QrCodeIcon,
  SwapIcon,
  TrashIcon,
  VideoCameraIcon,
} from 'phosphor-react-native'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { ActionMenuSheet, type MenuAction } from '@/components/farm/ActionMenuSheet'
import { CameraSourceSheet, type CameraSourceTarget } from '@/components/farm/settings/CameraSourceSheet'
import { MoveDeviceSheet, type MoveDeviceTarget } from '@/components/farm/settings/MoveDeviceSheet'
import { RemoveDeviceSheet, type RemovedDevice, type RemoveDeviceTarget } from '@/components/farm/settings/RemoveDeviceSheet'
import { SettingsActionBar } from '@/components/farm/settings/SettingsActionBar'
import { SettingsSection } from '@/components/farm/settings/SettingsSection'
import { SettingsTable, type SettingsTableRow } from '@/components/farm/settings/SettingsTable'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import type { SectionEditor } from '@/hooks/farm/useSingleSectionEdit'
import { usePalette } from '@/hooks/theme/usePalette'
import type { CameraStatus, ConfigSyncState, DeviceStatus } from '@/types'
import { isCameraStatusProblem } from '@/utils/cameraSource.utils'
import { formatDateTime } from '@/utils/date.utils'
import {
  type DeviceAction,
  getConfigApplyStep,
  getDeviceActions,
  getRestoreHoursLeft,
  isWithinRestoreWindow,
  withSimulatedLabel,
} from '@/utils/device.utils'
import { getCameraStatusLabel, getConfigApplyLabel, getDeviceStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'

export interface TechnicianListedDevice {
  _id: string
  device_id: string
  status: DeviceStatus
  // SYSTEM-FR-004 — thiết bị của bộ giả lập
  simulated?: boolean
  // ENV-FR-027 — chỉ controller có; camera không có cấu hình khu vực
  config_sync?: ConfigSyncState
  // FARM-FR-004b — chỉ camera đếm chim có: tình trạng camera IP nó đọc
  camera_status?: CameraStatus | null
}

// Một thiết bị gỡ trong 24 giờ còn khôi phục được (FARM-FR-008, GET …?removed=recent)
export interface TechnicianRemovedListedDevice {
  _id: string
  device_id: string
  decommissioned_at?: string | null
  decommission_reason?: string | null
  restorable_until: string
}

// Danh sách đã gỡ của mục, màn lọc theo khu vực (controller) hoặc nhà (camera); isError: tải lỗi, hiện câu lỗi và nút thử lại
export interface TechnicianRemovedDevicesOptions {
  items: TechnicianRemovedListedDevice[]
  isError: boolean
  onRetry: () => void
}

// Quản lý thiết bị đã lắp (kỹ thuật viên ở nhà được giao, SF-01, G-34): khu vực của mục (controller), các khu vực của nhà để
// dời, thay thiết bị (mở sheet thêm thiết bị ở chế độ thay), báo kết quả
export interface TechnicianDeviceManageOptions {
  zone?: { _id: string; zones: { _id: string; name: string }[] }
  onReplace?: (device: TechnicianListedDevice) => void
  onDone: (message: string) => void
}

interface TechnicianDeviceListSectionProps {
  id: string
  kind: 'camera' | 'controller'
  devices: TechnicianListedDevice[]
  scopeLabel: string
  editor: SectionEditor
  // Có quyền thêm thì truyền: nút "Thêm…" và ô QR ở chân card mở sheet đăng ký
  onAdd?: () => void
  // Có quyền quản lý thì truyền: bấm một dòng mở thao tác dời, thay, gỡ (FARM-FR-007b, 008)
  manage?: TechnicianDeviceManageOptions
  // Mở chi tiết thiết bị (trạng thái, chẩn đoán, bước áp cấu hình, khởi động lại — FARM-FR-013): người quản lý thấy dòng "Xem chi
  // tiết" đầu bảng thao tác, người khác bấm dòng là mở luôn
  onOpenDetail?: (device: TechnicianListedDevice) => void
  // Có thì hiện khối "Đã gỡ trong 24 giờ" như web, khôi phục kèm lý do; không có thì chỉ hiện dòng khôi phục ngay sau khi gỡ
  removed?: TechnicianRemovedDevicesOptions
}

// Tên và dòng phụ của từng thao tác trong bảng ⋮ của một thiết bị
function getActionText(action: DeviceAction): { label: string; caption: string } {
  if (action === 'move') return { label: t('Dời sang khu vực khác'), caption: t('Quét mã tầng mới hoặc chọn khu vực') }
  if (action === 'replace') return { label: t('Thay thiết bị'), caption: t('Quét nhãn thiết bị mới, giữ khu vực và lịch sử') }
  if (action === 'camera-source') {
    return { label: t('Cài đặt camera'), caption: t('Địa chỉ camera IP ở cửa nhà yến mà camera đếm chim đọc') }
  }
  return { label: t('Gỡ thiết bị'), caption: t('Ẩn khỏi danh sách, giữ lịch sử, khôi phục được trong 24 giờ') }
}

const ACTION_ICONS = {
  move: ArrowsLeftRightIcon,
  replace: SwapIcon,
  'camera-source': GearSixIcon,
  remove: TrashIcon,
} as const

// Bản riêng của kỹ thuật viên, chép từ DeviceListSection (04/12/2026, review PR: mỗi role một màn riêng): sửa khối của chủ trại
// không đổi màn kỹ thuật viên, và ngược lại
// Mục danh sách thiết bị: camera AI của nhà (FARM-FR-004) hoặc controller của một tầng (FARM-FR-003). Không có nút "Sửa": thiết bị
// thêm bằng nhãn QR / nhập tay; kỹ thuật viên bấm một thiết bị để dời, thay, gỡ (FARM-FR-007b, 008). Thiết bị gỡ trong 24 giờ hiện
// dưới bảng với hạn còn lại và nút khôi phục (removed, 13/12/2026, như phần của chủ trại và web); màn không truyền removed thì nút
// khôi phục chỉ có ngay sau khi gỡ, lúc mục này còn mở
export function TechnicianDeviceListSection({
  id,
  kind,
  devices,
  scopeLabel,
  editor,
  onAdd,
  manage,
  onOpenDetail,
  removed,
}: TechnicianDeviceListSectionProps) {
  const palette = usePalette()
  const isCamera = kind === 'camera'
  const onlineCount = devices.filter(device => device.status === 'ONLINE').length
  const [menuDevice, setMenuDevice] = useState<TechnicianListedDevice | null>(null)
  const [moveTarget, setMoveTarget] = useState<MoveDeviceTarget | null>(null)
  const [removeTarget, setRemoveTarget] = useState<RemoveDeviceTarget | null>(null)
  const [recentlyRemoved, setRecentlyRemoved] = useState<RemovedDevice | null>(null)
  const [sourceTarget, setSourceTarget] = useState<CameraSourceTarget | null>(null)
  // Mỗi lần mở sheet một key mới để sheet bắt đầu trống
  const [sheetKey, setSheetKey] = useState(0)
  const canRestore = !removed && recentlyRemoved !== null && isWithinRestoreWindow(recentlyRemoved.decommissionedAt)

  const runAction = (action: DeviceAction, device: TechnicianListedDevice) => {
    setSheetKey(key => key + 1)
    if (action === 'move' && manage?.zone) {
      setMoveTarget({
        recordId: device._id,
        deviceId: device.device_id,
        status: device.status,
        zoneId: manage.zone._id,
        zones: manage.zone.zones,
      })
    } else if (action === 'replace') {
      manage?.onReplace?.(device)
    } else if (action === 'camera-source') {
      setSourceTarget({ cameraId: device._id, deviceId: device.device_id })
    } else if (action === 'remove') {
      setRemoveTarget({ mode: 'remove', kind, recordId: device._id, deviceId: device.device_id, status: device.status })
    }
  }

  const menuActions: MenuAction[] = menuDevice
    ? [
        ...(onOpenDetail
          ? [
              {
                icon: InfoIcon,
                label: t('Xem chi tiết'),
                caption: t('Trạng thái, chẩn đoán và khởi động lại thiết bị'),
                onPress: () => onOpenDetail(menuDevice),
              },
            ]
          : []),
        ...getDeviceActions(kind)
          .filter(action =>
            action === 'move' ? Boolean(manage?.zone) : action === 'replace' ? Boolean(manage?.onReplace) : true,
          )
          .map(action => ({
            icon: ACTION_ICONS[action],
            ...getActionText(action),
            onPress: () => runAction(action, menuDevice),
          })),
      ]
    : []

  const openRestore = () => {
    if (!recentlyRemoved) return
    setSheetKey(key => key + 1)
    setRemoveTarget({
      mode: 'restore',
      kind: recentlyRemoved.kind,
      recordId: recentlyRemoved.recordId,
      deviceId: recentlyRemoved.deviceId,
    })
  }

  // Khôi phục một thiết bị trong khối "Đã gỡ trong 24 giờ"
  const openRestoreOf = (device: TechnicianRemovedListedDevice) => {
    setSheetKey(key => key + 1)
    setRemoveTarget({ mode: 'restore', kind, recordId: device._id, deviceId: device.device_id })
  }

  const rows: SettingsTableRow[] = devices.map(device => {
    const statusLabel = getDeviceStatusLabel(device.status)
    // Controller kèm bước áp cấu hình khu vực dưới trạng thái (ENV-FR-027); cam khi chưa áp cấu hình mới (BR-24). Camera kèm tình
    // trạng camera IP (FARM-FR-004b); cam khi sai mật khẩu, không kết nối được hoặc không có hình
    const configStep = isCamera ? null : getConfigApplyStep(device.status, device.config_sync)
    const detailLabel = isCamera
      ? getCameraStatusLabel(device.camera_status)
      : configStep
        ? getConfigApplyLabel(configStep)
        : null
    const isLabelWarning = isCamera ? isCameraStatusProblem(device.camera_status) : configStep === 'mismatch'
    return {
      id: device._id,
      cells: [
        { text: device.device_id, accessory: <SimulatedBadge simulated={device.simulated} /> },
        {
          text: statusLabel,
          isMuted: device.status !== 'ONLINE',
          accessory: detailLabel ? (
            <Text variant="small" color={isLabelWarning ? palette.alert : palette.textSecondary} style={styles.rightText}>
              {detailLabel}
            </Text>
          ) : undefined,
        },
      ],
      onPress: manage ? () => setMenuDevice(device) : onOpenDetail ? () => onOpenDetail(device) : undefined,
      accessibilityLabel: `${device.device_id}: ${withSimulatedLabel(
        detailLabel ? `${statusLabel}, ${detailLabel}` : statusLabel,
        device.simulated,
      )}`,
    }
  })

  return (
    <>
      <SettingsSection
        icon={isCamera ? VideoCameraIcon : CpuIcon}
        title={isCamera ? t('Camera AI') : t('Bộ điều khiển')}
        subtitle={isCamera ? t('Đếm chim ở cửa ra vào của cả nhà') : t('Đo môi trường, bật tắt phun sương, quạt, loa')}
        scopeLabel={scopeLabel}
        isExpanded={editor.isExpanded(id)}
        onToggle={() => editor.toggle(id)}
        footerNote={onAdd ? t('Quét nhãn QR trên thiết bị hoặc nhập tay mã in trên nhãn') : undefined}
        footerTile={onAdd ? { icon: QrCodeIcon, label: t('Quét nhãn QR để thêm thiết bị'), onPress: onAdd } : undefined}
      >
        <SettingsTable
          columns={[
            { label: t('Thiết bị'), flex: 2 },
            { label: t('Trạng thái'), align: 'right', flex: 1.5 },
          ]}
          rows={rows}
          emptyText={isCamera ? t('Nhà chưa có camera') : t('Khu vực chưa có bộ điều khiển')}
        />
        {canRestore && recentlyRemoved && (
          <View style={styles.removedRow}>
            <ArrowCounterClockwiseIcon size={16} color={palette.textSecondary} />
            <Text variant="small" color={palette.textSecondary} style={styles.flex}>
              {t('Vừa gỡ {device}. Khôi phục được trong 24 giờ', { device: recentlyRemoved.deviceId })}
            </Text>
            <Button
              label={t('Khôi phục')}
              variant="link"
              onPress={openRestore}
              accessibilityLabel={t('Khôi phục {device}', { device: recentlyRemoved.deviceId })}
            />
          </View>
        )}
        {manage && removed && removed.isError && (
          <View style={styles.removedRow}>
            <FormMessage message={t('Không tải được danh sách thiết bị đã gỡ')} />
            <Button label={t('Thử lại')} variant="link" onPress={removed.onRetry} />
          </View>
        )}
        {manage && removed && removed.items.length > 0 && (
          <View style={styles.removedList}>
            <Text variant="small" weight="semiBold" color={palette.textSecondary}>
              {t('Đã gỡ trong 24 giờ')}
            </Text>
            {removed.items.map((device, index) => (
              <View
                key={device._id}
                style={[
                  styles.removedRow,
                  index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider },
                ]}
              >
                <View style={styles.flex}>
                  <Text variant="body" weight="semiBold" numberOfLines={1}>
                    {device.device_id}
                  </Text>
                  <Text variant="small" color={palette.textSecondary}>
                    {t('Gỡ lúc {time} · {reason}', {
                      time: device.decommissioned_at ? formatDateTime(device.decommissioned_at) : '_',
                      reason: device.decommission_reason || '_',
                    })}
                  </Text>
                  <Text variant="small" color={palette.textSecondary}>
                    {t('Còn {hours} giờ để khôi phục', { hours: getRestoreHoursLeft(device.restorable_until) })}
                  </Text>
                </View>
                <Button
                  label={t('Khôi phục')}
                  variant="link"
                  onPress={() => openRestoreOf(device)}
                  accessibilityLabel={t('Khôi phục {device}', { device: device.device_id })}
                />
              </View>
            ))}
          </View>
        )}
        {devices.length > 0 && <SettingsActionBar label={t('Đang trực tuyến')} value={`${onlineCount}/${devices.length}`} />}
        {onAdd && <Button label={isCamera ? t('Thêm camera') : t('Thêm bộ điều khiển')} size="md" onPress={onAdd} />}
      </SettingsSection>

      {manage && (
        <>
          <ActionMenuSheet
            visible={menuDevice !== null}
            title={menuDevice?.device_id ?? ''}
            actions={menuActions}
            onClose={() => setMenuDevice(null)}
          />
          <MoveDeviceSheet
            key={`move-${sheetKey}`}
            target={moveTarget}
            onClose={() => setMoveTarget(null)}
            onMoved={message => {
              setMoveTarget(null)
              manage.onDone(message)
            }}
          />
          <CameraSourceSheet
            key={`source-${sheetKey}`}
            target={sourceTarget}
            onClose={() => setSourceTarget(null)}
            onSaved={message => {
              setSourceTarget(null)
              manage.onDone(message)
            }}
          />
          <RemoveDeviceSheet
            key={`remove-${sheetKey}`}
            target={removeTarget}
            onClose={() => setRemoveTarget(null)}
            onDone={(message, removed) => {
              setRemoveTarget(null)
              setRecentlyRemoved(removed)
              manage.onDone(message)
            }}
          />
        </>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  removedRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, paddingVertical: Spacing.xs },
  removedList: { gap: Spacing.xs },
  flex: { flex: 1 },
  rightText: { textAlign: 'right' },
})
