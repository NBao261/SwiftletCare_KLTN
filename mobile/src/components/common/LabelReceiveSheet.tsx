import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { QrScanner } from '@/components/farm/settings/QrScanner'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { Text } from '@/components/ui/text'
import { TextField } from '@/components/ui/text-field'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { parseDeviceLabel } from '@/utils/qrCode.utils'

// Giới hạn mã trên nhãn, khớp api-spec (deviceId maxLength 40)
const DEVICE_ID_MAX_LENGTH = 40

interface LabelReceiveSheetProps {
  visible: boolean
  title: string
  // Câu dưới khung quét: nhận xong thì hệ thống làm gì
  hint: string
  submitLabel: string
  isSubmitting: boolean
  // Lỗi từ backend sau khi gửi (nhãn không thuộc kế hoạch, không phải máy đã cấp…)
  error: string | null
  onSubmit: (deviceId: string) => void
  onClose: () => void
}

// Nhận một máy bằng nhãn (FARM-FR-018 nhận máy của kế hoạch lắp đặt, OPS-FR-011 nhận máy thay): quét nhãn QR bằng camera sau hoặc
// nhập tay mã trên nhãn, xem lại mã rồi bấm nhận. Chỉ lấy mã thiết bị; mã kích hoạt trên nhãn bỏ ngay, không lưu (Report 4 §5.4).
// Màn mở sheet bằng key mới mỗi lần để bắt đầu lại từ khung quét
export function LabelReceiveSheet({
  visible,
  title,
  hint,
  submitLabel,
  isSubmitting,
  error,
  onSubmit,
  onClose,
}: LabelReceiveSheetProps) {
  const palette = usePalette()
  const [mode, setMode] = useState<'scan' | 'form'>('scan')
  const [deviceId, setDeviceId] = useState('')
  const [scanAttempt, setScanAttempt] = useState(0)
  const [scanNotice, setScanNotice] = useState<string | null>(null)

  const handleScanned = (data: string) => {
    const label = parseDeviceLabel(data)
    if (!label) {
      setScanNotice(t('Mã này không phải nhãn thiết bị SwiftletCare'))
      setScanAttempt(attempt => attempt + 1)
      return
    }
    setDeviceId(label.deviceId)
    setScanNotice(null)
    setMode('form')
  }

  const trimmed = deviceId.trim()

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.body}>
        <Text variant="heading" accessibilityRole="header">
          {title}
        </Text>
        {mode === 'scan' ? (
          <>
            <QrScanner key={scanAttempt} onScanned={handleScanned} />
            <FormMessage message={scanNotice} tone="error" />
            <Text variant="small" color={palette.textSecondary}>
              {t('Đưa nhãn QR trên thiết bị vào giữa khung')}
            </Text>
            <Button label={t('Nhập tay mã trên nhãn')} variant="link" onPress={() => setMode('form')} style={styles.center} />
          </>
        ) : (
          <>
            <TextField
              label={t('Mã thiết bị trên nhãn')}
              showsTitle
              isOnSurface
              value={deviceId}
              onChangeText={setDeviceId}
              maxLength={DEVICE_ID_MAX_LENGTH}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={t('VD: node_101')}
            />
            <Text variant="small" color={palette.textSecondary}>
              {hint}
            </Text>
            <FormMessage message={error} tone="error" />
            <Button label={submitLabel} onPress={() => onSubmit(trimmed)} disabled={trimmed === ''} loading={isSubmitting} />
            <Button
              label={t('Quét lại nhãn')}
              variant="link"
              onPress={() => {
                setScanAttempt(attempt => attempt + 1)
                setMode('scan')
              }}
              style={styles.center}
            />
          </>
        )}
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  body: { gap: Spacing.md },
  center: { alignSelf: 'center' },
})
