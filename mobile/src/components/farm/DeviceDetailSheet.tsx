import { useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { InfoIcon, WarningIcon } from 'phosphor-react-native'
import { SimulatedBadge } from '@/components/common/SimulatedBadge'
import { DeviceOpenWork } from '@/components/farm/DeviceOpenWork'
import { DevicePartsList } from '@/components/farm/DevicePartsList'
import { DeviceWifiSection } from '@/components/farm/DeviceWifiSection'
import { OtaFailureNotice } from '@/components/farm/OtaFailureNotice'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useRefreshControllersWhile } from '@/hooks/device/useRefreshControllersWhile'
import { useRestartController } from '@/hooks/device/useRestartController'
import { useNow } from '@/hooks/time/useNow'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { getDeviceRestartErrorMessage } from '@/utils/apiError.utils'
import { formatDateTime, formatTimeAgo } from '@/utils/date.utils'
import {
  formatFreeHeap,
  formatUptime,
  formatWifiSignal,
  getConfigApplyStep,
  getResetReasonLabel,
  getRestartBlockReason,
  getWifiQuality,
  isUnexpectedReset,
  isWaitingForWifiChange,
} from '@/utils/device.utils'
import { getDeviceWork } from '@/utils/deviceWork.utils'
import { getCameraStatusLabel, getConfigApplyLabel, getDeviceStatusLabel } from '@/utils/label.utils'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'
import type { CameraNode, SensorNode } from '@/types'

// Mỗi chừng này xem lại controller đang mở còn chờ kết quả đổi Wi-Fi hay cập nhật firmware không
const REFRESH_CHECK_MS = 30_000

// Thiết bị đang mở trong sheet chi tiết
export type SelectedDevice = { kind: 'controller'; device: SensorNode } | { kind: 'camera'; device: CameraNode }

interface DeviceDetailSheetProps {
  selected: SelectedDevice | null
  onClose: () => void
  // Màn của chủ trại truyền tên nhà: sheet có thêm bộ phận của bộ điều khiển và việc còn mở của thiết bị, như web
  houseName?: string
  // Thêm dòng "Ngày kích hoạt" như chi tiết thiết bị của web
  showsRegisteredDate?: boolean
  // Mở từ trang Thiết bị của chủ trại: nút sang Cài đặt của nhà để dời, thay, gỡ hay sửa địa chỉ camera
  onManage?: () => void
}

interface DetailRow {
  label: string
  value: string
  // Cam khi cần người xử lý: chưa áp cấu hình mới (CONFIG_MISMATCH, BR-24), camera IP lỗi, sóng yếu, khởi động bất thường
  isWarning?: boolean
}

// Các dòng chẩn đoán của thiết bị (FARM-FR-006) và bước áp cấu hình của controller (ENV-FR-027); thiếu số thì "_". Như web: sóng
// Wi-Fi kèm mức Rất tốt · Tốt · Khá · Yếu, lý do khởi động ghi bằng chữ, camera có tình trạng camera IP (FARM-FR-004b)
function getDetailRows(selected: SelectedDevice): DetailRow[] {
  const { device } = selected
  const heartbeat = device.last_heartbeat ? formatTimeAgo(device.last_heartbeat) : '_'
  if (selected.kind === 'camera') {
    const cameraStatus = selected.device.camera_status
    return [
      { label: t('Trạng thái'), value: getDeviceStatusLabel(device.status) },
      {
        label: t('Camera IP'),
        value: cameraStatus ? getCameraStatusLabel(cameraStatus) : '_',
        isWarning: Boolean(cameraStatus && cameraStatus !== 'OK'),
      },
      { label: t('Phiên bản mô hình'), value: selected.device.model_version ?? '_' },
      { label: t('Heartbeat gần nhất'), value: heartbeat },
    ]
  }
  const controller = selected.device
  const configStep = getConfigApplyStep(controller.status, controller.config_sync)
  return [
    { label: t('Trạng thái'), value: getDeviceStatusLabel(controller.status) },
    { label: t('Cấu hình khu vực'), value: getConfigApplyLabel(configStep), isWarning: configStep === 'mismatch' },
    {
      label: t('Phiên bản cấu hình đang chạy'),
      value: controller.applied_config_version == null ? '_' : String(controller.applied_config_version),
    },
    { label: t('Phiên bản firmware'), value: controller.firmware_version || '_' },
    { label: t('Thời gian chạy'), value: formatUptime(controller.booted_at) },
    {
      label: t('Sóng Wi-Fi'),
      value: formatWifiSignal(controller.rssi),
      isWarning: getWifiQuality(controller.rssi) === 'weak',
    },
    { label: t('Bộ nhớ trống'), value: formatFreeHeap(controller.free_heap) },
    {
      label: t('Lý do khởi động gần nhất'),
      value: getResetReasonLabel(controller.reset_reason),
      isWarning: isUnexpectedReset(controller.reset_reason),
    },
    { label: t('Địa chỉ IP'), value: controller.ip ?? '_' },
    { label: t('Heartbeat gần nhất'), value: heartbeat },
  ]
}

// Chi tiết một thiết bị: chẩn đoán chỉ xem; controller trực tuyến có nút khởi động lại từ xa (FARM-FR-013). Chủ trại có thêm, như
// web (10/12/2026): lần cập nhật firmware lỗi với nút "Cập nhật lại" và "Cài lại Wi-Fi" (đổi từ xa khi controller trực tuyến, firmware
// từ 2.4.4; không thì hướng dẫn tại chỗ). Thiết lập, chuyển, thay thiết bị làm ở luồng cài đặt thiết bị (SF-01)
export function DeviceDetailSheet({
  selected,
  onClose,
  houseName,
  showsRegisteredDate = false,
  onManage,
}: DeviceDetailSheetProps) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const restartController = useRestartController()
  const [result, setResult] = useState<{ tone: 'error' | 'success'; message: string } | null>(null)
  // Đang chờ heartbeat báo kết quả đổi Wi-Fi hay cập nhật firmware thì hỏi lại danh sách controller (màn mở truyền bản mới vào)
  const now = useNow(REFRESH_CHECK_MS)
  const openController = selected?.kind === 'controller' ? selected.device : null
  useRefreshControllersWhile(
    openController !== null && (isWaitingForWifiChange(openController, now) || Boolean(openController.ota_pending)),
  )
  if (!selected) return null

  const controller = selected.kind === 'controller' ? selected.device : null
  const canRestart = controller !== null && canPerform(user, 'restartController')
  const canReconfigureWifi = controller !== null && canPerform(user, 'reconfigureWifi')
  const canRetryOta = controller !== null && canPerform(user, 'retryControllerOta')
  // Đang ngoại tuyến hay firmware cũ hơn 1.4.0 thì backend không gửi lệnh: khoá nút và nói lý do, như web
  const restartBlockReason = controller ? getRestartBlockReason(controller) : null
  // Câu việc cần làm ở đầu sheet, như web (DeviceWorkPanel); cập nhật firmware đã có khối riêng kèm nút thì không nhắc lại
  const work = getDeviceWork(selected, now)
  const showsOtaNotice = canRetryOta && controller !== null && Boolean(controller.ota_pending || controller.ota_failed)

  const { registered_at: registeredAt } = selected.device
  const rows = showsRegisteredDate
    ? [...getDetailRows(selected), { label: t('Ngày kích hoạt'), value: registeredAt ? formatDateTime(registeredAt) : '_' }]
    : getDetailRows(selected)

  // Khởi động lại controller
  const handleRestart = () => {
    if (!controller) return
    NativeAlert.alert(
      t('Khởi động lại {device}?', { device: controller.device_id }),
      t('Bộ điều khiển sẽ mất kết nối trong lúc khởi động rồi tự kết nối lại.'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Khởi động lại'),
          onPress: () => {
            setResult(null)
            restartController.mutate(controller._id, {
              onSuccess: () => setResult({ tone: 'success', message: t('Đã gửi lệnh khởi động lại') }),
              onError: error => setResult({ tone: 'error', message: getDeviceRestartErrorMessage(error) }),
            })
          },
        },
      ],
    )
  }

  // Đóng sheet thì bỏ kết quả của lần khởi động trước
  const handleClose = () => {
    setResult(null)
    onClose()
  }

  return (
    <BottomSheet visible onClose={handleClose}>
      <Text variant="heading" numberOfLines={1}>
        {selected.device.device_id}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {selected.kind === 'controller' ? t('Bộ điều khiển') : t('Camera AI')}
      </Text>
      <SimulatedBadge simulated={selected.device.simulated} />
      {work && !showsOtaNotice && (
        <View style={[styles.workBox, { backgroundColor: palette.surfaceStrong }]}>
          {work.tone === 'warn' ? (
            <WarningIcon size={20} color={palette.alert} weight="fill" />
          ) : (
            <InfoIcon size={20} color={palette.textSecondary} />
          )}
          <Text
            variant="small"
            weight={work.tone === 'warn' ? 'semiBold' : undefined}
            color={work.tone === 'warn' ? undefined : palette.textSecondary}
            style={styles.label}
          >
            {work.text}
          </Text>
        </View>
      )}
      {canRetryOta && controller && <OtaFailureNotice controller={controller} />}
      <View>
        {rows.map((row, index) => (
          <View
            key={row.label}
            style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
            accessible
            accessibilityLabel={`${row.label}: ${row.value}`}
          >
            <Text variant="body" color={palette.textSecondary} style={styles.label}>
              {row.label}
            </Text>
            <Text
              variant="body"
              weight="semiBold"
              numberOfLines={1}
              color={row.isWarning ? palette.alert : undefined}
              style={styles.value}
            >
              {row.value}
            </Text>
          </View>
        ))}
      </View>
      {canRestart && controller && (
        <View style={styles.actions}>
          <Button
            label={t('Khởi động lại')}
            variant="outline"
            size="md"
            onPress={handleRestart}
            loading={restartController.isPending}
            disabled={restartBlockReason !== null}
          />
          {restartBlockReason && (
            <Text variant="small" color={palette.textSecondary}>
              {restartBlockReason}
            </Text>
          )}
          <FormMessage message={result?.message} tone={result?.tone} />
        </View>
      )}
      {canReconfigureWifi && controller && <DeviceWifiSection key={controller._id} controller={controller} />}
      {onManage && (
        <Button
          label={controller ? t('Dời, thay hay gỡ thiết bị') : t('Địa chỉ camera, gỡ thiết bị')}
          variant="outline"
          size="md"
          onPress={() => {
            handleClose()
            onManage()
          }}
        />
      )}
      {houseName !== undefined && controller && <DevicePartsList controller={controller} />}
      {houseName !== undefined && (
        <DeviceOpenWork nodeId={selected.device._id} houseName={houseName} onCloseSheet={handleClose} />
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm },
  label: { flex: 1 },
  // Giá trị dài (tình trạng camera IP) cắt bớt thay vì ép mất nhãn
  value: { flexShrink: 1, maxWidth: '60%', textAlign: 'right' },
  actions: { gap: Spacing.sm },
  workBox: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, padding: Spacing.md, borderRadius: Radius.md },
})
