import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { DeviceWifiGuide } from '@/components/farm/settings/DeviceWifiGuide'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { useChangeControllerWifi } from '@/hooks/device/useChangeControllerWifi'
import { usePalette } from '@/hooks/theme/usePalette'
import type { SensorNode, WifiChange } from '@/types'
import { getWifiChangeErrorMessage, readApiError } from '@/utils/apiError.utils'
import { formatVietnamTime } from '@/utils/date.utils'
import { canChangeWifiRemotely, getWifiChangeError } from '@/utils/device.utils'
import { t } from '@/utils/i18n.utils'

interface DeviceWifiSectionProps {
  controller: SensorNode
}

// Câu trạng thái của lần đổi Wi-Fi gần nhất, như web (wifiChange.status.*)
function getWifiChangeStatusText(change: WifiChange): string {
  const time = formatVietnamTime(change.finished_at ?? change.requested_at)
  if (change.status === 'APPLIED') return t('Bộ điều khiển đã chuyển sang Wi-Fi {ssid} lúc {time}.', { ssid: change.ssid, time })
  if (change.status === 'FAILED') {
    return t(
      'Bộ điều khiển không vào được Wi-Fi {ssid} nên vẫn dùng Wi-Fi cũ ({time}). Kiểm tra tên, mật khẩu và Wi-Fi 2,4 GHz rồi gửi lại.',
      { ssid: change.ssid, time },
    )
  }
  return t('Đã gửi Wi-Fi {ssid} lúc {time}. Đang chờ bộ điều khiển chuyển, khoảng 1 phút.', { ssid: change.ssid, time })
}

// "Cài lại Wi-Fi" của controller (FARM-FR-003b) trong sheet thiết bị của chủ trại (bản riêng của role, 10/12/2026), như hộp Cài lại
// Wi-Fi của web (WifiResetGuideModal): controller đang kết nối và firmware từ 2.4.4 thì đổi Wi-Fi từ xa ngay ở đây (tên, mật khẩu
// mới; mật khẩu chỉ gửi đi, không giữ lại sau khi gửi), kèm kết quả lần đổi gần nhất; mất kết nối hay firmware cũ thì hướng dẫn cài
// lại tại chỗ qua mạng cài đặt
export function DeviceWifiSection({ controller }: DeviceWifiSectionProps) {
  const palette = usePalette()
  const changeWifi = useChangeControllerWifi()
  const [isOpen, setOpen] = useState(false)
  const [ssid, setSsid] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitted, setSubmitted] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  // Hướng dẫn cài tại chỗ: luôn hiện khi không đổi từ xa được; khi đổi được thì mở bằng nút, hoặc tự mở khi thiết bị vừa mất kết nối
  const [isGuideShown, setGuideShown] = useState(false)
  const isRemote = canChangeWifiRemotely(controller)
  const formError = getWifiChangeError(ssid, password)
  const change = controller.wifi_change

  const handleSend = () => {
    setSubmitted(true)
    setSendError(null)
    if (formError) return
    changeWifi.mutate(
      { sensorNodeId: controller._id, ssid, password },
      {
        onSuccess: () => {
          setPassword('')
          setSubmitted(false)
        },
        onError: error => {
          setSendError(getWifiChangeErrorMessage(error))
          const { status } = readApiError(error)
          if (status === 409 || status === 501) setGuideShown(true)
        },
      },
    )
  }

  const toggle = () => {
    setOpen(open => !open)
    setSendError(null)
  }

  return (
    <View style={styles.gap}>
      <Button label={isOpen ? t('Ẩn cài lại Wi-Fi') : t('Cài lại Wi-Fi')} variant="outline" size="md" onPress={toggle} />
      {isOpen && isRemote && (
        <View style={styles.gap}>
          <Text variant="body" weight="semiBold" accessibilityRole="header">
            {t('Đổi Wi-Fi từ xa')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {controller.wifi_ssid
              ? t('Đang dùng Wi-Fi {ssid}. Bộ điều khiển đang kết nối nên có thể đổi Wi-Fi ngay ở đây.', {
                  ssid: controller.wifi_ssid,
                })
              : t('Bộ điều khiển đang kết nối nên có thể đổi Wi-Fi ngay ở đây.')}
          </Text>
          {change && (
            <Text variant="small" color={change.status === 'FAILED' ? palette.alert : palette.textSecondary}>
              {getWifiChangeStatusText(change)}
            </Text>
          )}
          <TextField
            label={t('Tên Wi-Fi mới')}
            showsTitle
            isOnSurface
            value={ssid}
            onChangeText={setSsid}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TextField
            label={t('Mật khẩu Wi-Fi mới')}
            showsTitle
            isOnSurface
            isPassword
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text variant="small" color={palette.textSecondary}>
            {t(
              'Wi-Fi mới phải đang phát tới bộ điều khiển. Bộ điều khiển thử Wi-Fi mới khoảng 20 giây; không vào được thì nó quay lại Wi-Fi cũ. Mật khẩu chỉ gửi tới bộ điều khiển, hệ thống không lưu.',
            )}
          </Text>
          <FormMessage message={(isSubmitted ? formError : null) ?? sendError} tone="error" />
          <Button label={t('Gửi Wi-Fi mới')} size="md" onPress={handleSend} loading={changeWifi.isPending} />
          <Button
            label={isGuideShown ? t('Ẩn cách cài tại chỗ') : t('Khi bộ điều khiển đã mất kết nối')}
            variant="link"
            onPress={() => setGuideShown(shown => !shown)}
            style={styles.start}
          />
        </View>
      )}
      {isOpen && (!isRemote || isGuideShown) && <DeviceWifiGuide deviceId={controller.device_id} afterWifiChange />}
    </View>
  )
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.sm },
  start: { alignSelf: 'flex-start' },
})
