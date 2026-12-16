import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { KeyboardIcon, QrCodeIcon } from 'phosphor-react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { CameraSourcePanel } from '@/components/farm/settings/CameraSourceSheet'
import { DeviceSetupProgress } from '@/components/farm/settings/DeviceSetupProgress'
import { DeviceWifiGuide } from '@/components/farm/settings/DeviceWifiGuide'
import { QrScanner } from '@/components/farm/settings/QrScanner'
import { SettingsActionBar } from '@/components/farm/settings/SettingsActionBar'
import { SettingsMetaGrid } from '@/components/farm/settings/SettingsMetaGrid'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useRegisterCameraNode } from '@/hooks/device/useRegisterCameraNode'
import { useRegisterSensorNode } from '@/hooks/device/useRegisterSensorNode'
import { useReplaceSensorNode } from '@/hooks/device/useReplaceSensorNode'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import { getDeviceRegisterErrorMessage } from '@/utils/apiError.utils'
import { ACTIVATION_KEY_MAX_LENGTH, DEVICE_ID_MAX_LENGTH, DEVICE_REASON_MAX_LENGTH, getDeviceIdError } from '@/utils/device.utils'
import { parseDeviceLabel, parseZoneCode } from '@/utils/qrCode.utils'
import { t } from '@/utils/i18n.utils'

// Thiết bị gắn vào đâu: camera AI gắn nhà (FARM-FR-004), controller gắn một tầng (FARM-FR-003). zones: các khu vực của nhà
// đang mở, để chọn từ danh sách khi không quét mã tầng (FARM-FR-007)
// expectedDeviceId: mở từ phiếu lắp đặt, mã trên nhãn của máy phiếu phải lắp — điền sẵn ô mã thiết bị, quét nhãn vẫn ghi đè
export type AddDeviceTarget =
  | { kind: 'camera'; houseId: string; name: string; expectedDeviceId?: string }
  | { kind: 'controller'; zoneId: string; name: string; zones: { _id: string; name: string }[]; expectedDeviceId?: string }
  // Thay controller hỏng (FARM-FR-008): thiết bị mới vào đúng khu vực của thiết bị cũ nên không chọn khu vực
  | { kind: 'replace'; oldRecordId: string; oldDeviceId: string; zoneId: string; name: string }

interface AddDeviceSheetProps {
  // null: sheet đóng. Mỗi lần mở, màn truyền key mới để sheet bắt đầu trống
  target: AddDeviceTarget | null
  onClose: () => void
  onRegistered: (message: string) => void
}

// scan: quét nhãn (và mã tầng); form: xem lại, chọn khu vực, gửi; zone-scan: quét mã tầng; camera-source: địa chỉ camera IP của
// camera vừa đăng ký; setup: hướng dẫn Wi-Fi + tiến trình
type SheetMode = 'scan' | 'form' | 'zone-scan' | 'camera-source' | 'setup'

// Thiết bị vừa đăng ký: mã in trên nhãn và _id bản ghi để theo dõi tiến trình
interface RegisteredDevice {
  deviceId: string
  recordId: string
}

// Setup thiết bị bằng hai lần quét (SF-01): nhãn thiết bị `swiftletcare://claim?…` và mã tầng `swiftletcare://zone?…`, theo
// thứ tự nào cũng được (hoặc gõ tay mã trên nhãn, chọn khu vực từ danh sách) → đăng ký → hướng dẫn cài Wi-Fi (FARM-FR-003b)
// → tiến trình (FARM-FR-012). Mã kích hoạt chỉ nằm trong ô nhập và đi một lần tới API — không lưu, không ghi log (FARM-FR-010).
// Chế độ thay (FARM-FR-008): chỉ quét nhãn thiết bị mới và ghi lý do, thiết bị mới vào khu vực của thiết bị cũ
// Camera đếm chim: đăng ký xong thì nhập địa chỉ camera IP (FARM-FR-004b, để sau được) rồi chờ tới khi có hình, như web.
export function AddDeviceSheet({ target, onClose, onRegistered }: AddDeviceSheetProps) {
  const palette = usePalette()
  const directory = useZoneDirectory()
  const registerSensorNode = useRegisterSensorNode()
  const registerCameraNode = useRegisterCameraNode()
  const replaceSensorNode = useReplaceSensorNode()
  const [mode, setMode] = useState<SheetMode>('scan')
  // Câu dưới khung quét: chỉ câu đã chọn khu vực theo mã tầng là thành công, còn lại là quét nhầm
  const [scanNotice, setScanNotice] = useState<{ text: string; tone: 'error' | 'success' } | null>(null)
  const [deviceId, setDeviceId] = useState(target && target.kind !== 'replace' ? (target.expectedDeviceId ?? '') : '')
  const [activationKey, setActivationKey] = useState('')
  const [reason, setReason] = useState('')
  const [zoneId, setZoneId] = useState(target?.kind === 'controller' || target?.kind === 'replace' ? target.zoneId : '')
  const [registered, setRegistered] = useState<RegisteredDevice | null>(null)
  const isCamera = target?.kind === 'camera'
  const isReplace = target?.kind === 'replace'
  const mutation = isCamera ? registerCameraNode : isReplace ? replaceSensorNode : registerSensorNode
  const houseZones = target?.kind === 'controller' ? target.zones : []

  // Tên khu vực đang chọn: khu vực của nhà đang mở ghi tên; khu vực nhà khác (quét mã tầng nhà khác) ghi kèm tên nhà
  const getZoneName = (id: string): string => {
    const zoneInHouse = houseZones.find(zone => zone._id === id)
    if (zoneInHouse) return zoneInHouse.name
    const zone = directory.zoneById.get(id)
    if (!zone) return '_'
    const house = directory.houseById.get(zone.house_id)
    return house ? `${house.name} › ${zone.name}` : zone.name
  }

  // Mã tầng đọc được: chỉ nhận khu vực người dùng được xem (backend vẫn kiểm quyền, 403 nếu không có, FARM-FR-007)
  const applyZoneCode = (scannedZoneId: string): boolean => {
    if (!directory.zoneById.has(scannedZoneId)) {
      setScanNotice({ text: t('Mã tầng này không thuộc trang trại của bạn'), tone: 'error' })
      return false
    }
    setZoneId(scannedZoneId)
    return true
  }

  // Quét ở bước đầu: nhãn thiết bị thì sang xem lại; mã tầng (controller) thì nhớ khu vực rồi quét tiếp nhãn
  const handleScanned = (data: string) => {
    const label = parseDeviceLabel(data)
    if (label) {
      setDeviceId(label.deviceId)
      setActivationKey(label.activationKey)
      setScanNotice(null)
      setMode('form')
      return
    }
    const scannedZoneId = parseZoneCode(data)
    if (scannedZoneId && target?.kind === 'controller') {
      if (applyZoneCode(scannedZoneId)) {
        setScanNotice({
          text: t('Đã chọn {zone}. Giờ quét nhãn dán trên thiết bị', { zone: getZoneName(scannedZoneId) }),
          tone: 'success',
        })
      }
      return
    }
    setScanNotice({ text: getWrongCodeNotice(Boolean(scannedZoneId)), tone: 'error' })
  }

  // Quét nhầm mã ở bước quét nhãn: mã tầng khi không cần (camera gắn nhà, thiết bị thay vào đúng khu vực cũ) hoặc mã lạ
  const getWrongCodeNotice = (isZoneCode: boolean): string => {
    if (!isZoneCode) return t('Mã này không phải nhãn thiết bị SwiftletCare')
    return isCamera
      ? t('Camera gắn theo nhà, không cần mã tầng. Hãy quét nhãn dán trên camera')
      : t('Thiết bị thay lắp vào khu vực của thiết bị cũ, không cần mã tầng. Hãy quét nhãn thiết bị mới')
  }

  // Quét mã tầng từ bước xem lại: đọc được thì quay lại bước xem lại
  const handleZoneScanned = (data: string) => {
    const scannedZoneId = parseZoneCode(data)
    if (!scannedZoneId) {
      setScanNotice({ text: t('Mã này không phải mã tầng SwiftletCare'), tone: 'error' })
      return
    }
    if (applyZoneCode(scannedZoneId)) {
      setScanNotice(null)
      setMode('form')
    }
  }

  const submit = () => {
    if (!target) return
    const payload = { device_id: deviceId.trim(), secret_key: activationKey.trim() }
    const onSuccess = (device: { _id: string }) => {
      setRegistered({ deviceId: payload.device_id, recordId: device._id })
      // Bỏ mã kích hoạt khỏi ô nhập ngay khi đã gửi xong
      setActivationKey('')
      setMode(target.kind === 'camera' ? 'camera-source' : 'setup')
    }
    if (target.kind === 'camera') {
      registerCameraNode.mutate({ ...payload, house_id: target.houseId }, { onSuccess })
    } else if (target.kind === 'replace') {
      replaceSensorNode.mutate(
        {
          sensorNodeId: target.oldRecordId,
          new_device_id: payload.device_id,
          secret_key: payload.secret_key,
          reason: reason.trim(),
        },
        { onSuccess: result => onSuccess(result.newNode) },
      )
    } else {
      registerSensorNode.mutate({ ...payload, zone_id: zoneId }, { onSuccess })
    }
  }

  // Câu báo xong: thay thiết bị ghi cả mã thiết bị cũ
  const getDoneMessage = (newDeviceId: string): string =>
    target?.kind === 'replace'
      ? t('Đã thay {old} bằng {device}', { old: target.oldDeviceId, device: newDeviceId })
      : t('Đã thêm {device}', { device: newDeviceId })

  const finish = () => {
    if (!registered) return
    onRegistered(getDoneMessage(registered.deviceId))
  }

  // Thay bằng chính thiết bị cũ: backend trả 400 như mã kích hoạt sai, nên chặn và báo đúng lý do ngay trên máy
  const isSameAsOldDevice = target?.kind === 'replace' && deviceId.trim() === target.oldDeviceId
  // Mã gõ tay sai mẫu: báo ngay trên máy như web, không gửi đi
  const deviceIdError = getDeviceIdError(deviceId)
  const isFilled =
    !isSameAsOldDevice &&
    deviceIdError === null &&
    deviceId.trim() !== '' &&
    activationKey.trim() !== '' &&
    (isCamera || zoneId !== '') &&
    (!isReplace || reason.trim() !== '')

  const renderScan = () => (
    <View style={styles.body}>
      <QrScanner onScanned={handleScanned} />
      <FormMessage message={scanNotice?.text ?? null} tone={scanNotice?.tone} />
      <Text variant="small" color={palette.textSecondary}>
        {isCamera
          ? t('Đưa nhãn QR trên camera vào giữa khung')
          : isReplace
            ? t('Đưa nhãn QR trên thiết bị mới vào giữa khung')
            : t('Quét nhãn trên thiết bị và mã QR dán ở tầng, thứ tự nào cũng được')}
      </Text>
      <Button label={t('Nhập tay mã trên nhãn')} variant="link" onPress={() => setMode('form')} style={styles.center} />
      <View style={styles.switchRow}>
        <KeyboardIcon size={16} color={palette.textSecondary} />
        <Text variant="small" color={palette.textSecondary}>
          {t('Không quét được thì nhập hai mã in dưới mã QR')}
        </Text>
      </View>
    </View>
  )

  const renderZoneScan = () => (
    <View style={styles.body}>
      <QrScanner onScanned={handleZoneScanned} />
      <FormMessage message={scanNotice?.text ?? null} tone={scanNotice?.tone} />
      <Text variant="small" color={palette.textSecondary}>
        {t('Đưa mã QR dán ở tầng vào giữa khung')}
      </Text>
      <Button
        label={t('Chọn khu vực từ danh sách')}
        variant="link"
        onPress={() => {
          setScanNotice(null)
          setMode('form')
        }}
        style={styles.center}
      />
    </View>
  )

  const renderForm = () => (
    <View style={styles.body}>
      <SettingsMetaGrid
        items={[
          ...(isCamera ? [{ label: t('Gắn vào nhà'), value: target?.name, isFullWidth: true }] : []),
          ...(target?.kind === 'replace'
            ? [{ label: t('Thay cho thiết bị'), value: target.oldDeviceId, isFullWidth: true }]
            : []),
          {
            label: t('Mã thiết bị'),
            input: {
              value: deviceId,
              onChangeText: setDeviceId,
              label: t('Mã thiết bị'),
              keyboardType: 'default' as const,
              // Gõ quá giới hạn vài ký tự để còn thấy câu báo, như web
              maxLength: DEVICE_ID_MAX_LENGTH + 10,
            },
            error: deviceIdError ?? undefined,
            isFullWidth: true,
          },
          {
            label: t('Mã kích hoạt'),
            input: {
              value: activationKey,
              onChangeText: setActivationKey,
              label: t('Mã kích hoạt'),
              keyboardType: 'default' as const,
              autoCapitalize: 'characters' as const,
              maxLength: ACTIVATION_KEY_MAX_LENGTH,
            },
            isFullWidth: true,
          },
          // Thay thiết bị: lý do bắt buộc, backend ghi vào bản ghi gỡ của thiết bị cũ
          ...(isReplace
            ? [
                {
                  label: t('Lý do thay'),
                  input: {
                    value: reason,
                    onChangeText: setReason,
                    label: t('Lý do thay'),
                    keyboardType: 'default' as const,
                    autoCapitalize: 'sentences' as const,
                    maxLength: DEVICE_REASON_MAX_LENGTH,
                  },
                  isFullWidth: true,
                },
              ]
            : []),
        ]}
      />
      {target?.kind === 'replace' && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Lắp vào khu vực: {zone}', { zone: getZoneName(zoneId) })}
        </Text>
      )}
      {target?.kind === 'controller' && (
        <View style={styles.zonePicker}>
          <Text variant="small" color={palette.textSecondary}>
            {t('Gắn vào khu vực: {zone}', { zone: zoneId ? getZoneName(zoneId) : '_' })}
          </Text>
          {houseZones.length > 1 && (
            <ChoiceChips
              options={houseZones.map(zone => ({ id: zone._id, label: zone.name }))}
              selectedId={zoneId}
              onSelect={setZoneId}
              placement="card"
              accessibilityLabel={t('Chọn khu vực')}
            />
          )}
          <View style={styles.switchRow}>
            <QrCodeIcon size={16} color={palette.textSecondary} />
            <Button
              label={t('Quét mã tầng')}
              variant="link"
              onPress={() => {
                setScanNotice(null)
                setMode('zone-scan')
              }}
            />
          </View>
        </View>
      )}
      <FormMessage message={isSameAsOldDevice ? t('Thiết bị mới phải khác thiết bị cũ') : null} />
      <FormMessage message={mutation.error ? getDeviceRegisterErrorMessage(mutation.error) : null} />
      <SettingsActionBar
        label={isReplace ? t('Thay thiết bị') : t('Đăng ký thiết bị')}
        onPress={submit}
        disabled={!isFilled}
        loading={mutation.isPending}
        accessibilityLabel={isReplace ? t('Thay thiết bị') : t('Đăng ký thiết bị')}
      />
      <View style={styles.switchRow}>
        <QrCodeIcon size={16} color={palette.textSecondary} />
        <Button
          label={t('Quét lại nhãn QR')}
          variant="link"
          onPress={() => {
            setScanNotice(null)
            setMode('scan')
          }}
        />
      </View>
    </View>
  )

  // Camera đếm chim lấy hình từ camera IP ở cửa nhà yến: chưa có địa chỉ thì đăng ký xong vẫn không đếm được
  const renderCameraSource = () =>
    registered ? (
      <>
        <FormMessage tone="success" message={getDoneMessage(registered.deviceId)} />
        <Text variant="small" color={palette.textSecondary}>
          {t('Nhập địa chỉ camera IP ở cửa nhà yến. Camera đếm chim tự lấy địa chỉ này, không cần sửa gì trên máy đếm chim.')}
        </Text>
        <CameraSourcePanel
          cameraId={registered.recordId}
          cancelLabel={t('Để sau')}
          onClose={() => setMode('setup')}
          onSaved={() => setMode('setup')}
        />
      </>
    ) : null

  const renderSetup = () =>
    registered ? (
      <ScrollView style={styles.setupScroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <FormMessage
          tone="success"
          message={
            isReplace
              ? getDoneMessage(registered.deviceId)
              : t('Đã đăng ký {device} vào {place}', {
                  device: registered.deviceId,
                  place: isCamera ? (target?.name ?? '_') : getZoneName(zoneId),
                })
          }
        />
        {/* Camera là máy đếm chim tự nối mạng, không có bước cài Wi-Fi trên điện thoại */}
        {!isCamera && <DeviceWifiGuide deviceId={registered.deviceId} />}
        <DeviceSetupProgress
          kind={isCamera ? 'camera' : 'controller'}
          deviceRecordId={registered.recordId}
          waitsForVideo={isCamera}
          onEditSource={isCamera ? () => setMode('camera-source') : undefined}
        />
        <Button label={t('Xong')} onPress={finish} />
      </ScrollView>
    ) : null

  const getSheetTitle = (): string => {
    if (isCamera) return t('Thêm camera AI')
    return isReplace ? t('Thay bộ điều khiển') : t('Thêm bộ điều khiển')
  }

  const renderBody = () => {
    if (mode === 'setup') return renderSetup()
    if (mode === 'camera-source') return renderCameraSource()
    if (mode === 'zone-scan') return renderZoneScan()
    if (mode === 'form') return renderForm()
    return renderScan()
  }

  return (
    // Đang ở bước theo dõi: đóng sheet cũng tính là xong (thiết bị đã đăng ký)
    <BottomSheet visible={target !== null} onClose={registered ? finish : onClose}>
      <View style={styles.header}>
        <Text variant="heading" style={styles.flex}>
          {getSheetTitle()}
        </Text>
        <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.overline} numberOfLines={1}>
          {isCamera ? (target?.name ?? '') : zoneId ? getZoneName(zoneId) : ''}
        </Text>
      </View>
      {renderBody()}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
  overline: { textTransform: 'uppercase', letterSpacing: 1, maxWidth: '45%' },
  body: { gap: Spacing.md },
  center: { alignSelf: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.xs },
  zonePicker: { gap: Spacing.sm },
  setupScroll: { maxHeight: 520 },
})
