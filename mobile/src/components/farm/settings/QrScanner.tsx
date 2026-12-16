import { useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { BorderWidth, Radius } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { getScanKey } from '@/utils/qrCode.utils'

// Khung ngắm vuông giữa vùng camera
const FRAME_RATIO = '60%'

// Nháy khung ngắm hai lần: mờ đi rồi sáng lại, mỗi chặng một khoảng ngắn
const BLINK_OPACITY = 0.15
const BLINK_STEP_MS = 120
const BLINK_STEPS = 4
// Nghỉ giữa hai mã khác nhau: đủ một lượt nháy, và không nhận thêm mã khi màn đang chuyển bước
const NEXT_CODE_PAUSE_MS = 600
// Mã vừa đọc chỉ được đọc lại sau khi rời khung chừng này
const SAME_CODE_AWAY_MS = 1500

interface QrScannerProps {
  // Đọc được một mã: gửi chữ trong mã ra ngoài. Màn không nhận mã thì cứ để khung quét, khung nháy rồi quét tiếp
  onScanned: (data: string) => void
}

// Quét mã QR bằng camera sau (expo-camera, SF-01): chỉ nhận mã QR; chưa cấp quyền camera thì hỏi
// Camera giữ nguyên suốt lúc quét: dựng lại hay tắt bật onBarcodeScanned đều làm camera mở lại và chớp đen
export function QrScanner({ onScanned }: QrScannerProps) {
  const palette = usePalette()
  const [permission, requestPermission] = useCameraPermissions()
  const frameOpacity = useSharedValue(1)
  const isReducedMotion = useReducedMotion()
  const frameStyle = useAnimatedStyle(() => ({ opacity: frameOpacity.get() }))
  // Lần cuối thấy từng mã còn trong khung (khoá getScanKey, không giữ mã kích hoạt), và lúc được nhận mã tiếp theo
  const lastSeenAt = useRef(new Map<string, number>())
  const nextCodeAt = useRef(0)

  // Camera báo liên tục khi mã còn trong khung: mỗi mã chỉ xử lý một lần cho tới khi đưa ra rồi đưa vào lại
  const handleBarcode = (data: string) => {
    const now = Date.now()
    // Bỏ các mã đã rời khung, để bộ nhớ chỉ giữ mã đang thấy
    for (const [key, seenAt] of lastSeenAt.current) {
      if (now - seenAt >= SAME_CODE_AWAY_MS) lastSeenAt.current.delete(key)
    }
    const scanKey = getScanKey(data)
    const isStillInFrame = lastSeenAt.current.has(scanKey)
    if (!isStillInFrame && now < nextCodeAt.current) return
    lastSeenAt.current.set(scanKey, now)
    if (isStillInFrame) return
    nextCodeAt.current = now + NEXT_CODE_PAUSE_MS
    if (!isReducedMotion) {
      frameOpacity.set(1)
      frameOpacity.set(withRepeat(withTiming(BLINK_OPACITY, { duration: BLINK_STEP_MS }), BLINK_STEPS, true))
    }
    onScanned(data)
  }

  if (!permission) return <Skeleton width="100%" height={280} />
  if (!permission.granted) {
    return (
      <EmptyState
        message={
          permission.canAskAgain
            ? t('Cần quyền camera để quét nhãn QR')
            : t('Camera đã bị chặn. Bật lại trong Cài đặt của máy hoặc nhập tay')
        }
        actionLabel={permission.canAskAgain ? t('Cho phép camera') : undefined}
        onAction={permission.canAskAgain ? requestPermission : undefined}
      />
    )
  }

  return (
    <View style={[styles.viewport, { backgroundColor: palette.inverse }]}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => handleBarcode(data)}
        accessibilityLabel={t('Khung camera quét mã QR')}
      />
      <Animated.View style={[styles.frame, { borderColor: palette.primary }, frameStyle]} pointerEvents="none" />
    </View>
  )
}

const styles = StyleSheet.create({
  viewport: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: FRAME_RATIO,
    aspectRatio: 1,
    borderWidth: BorderWidth.strong * 2,
    borderRadius: Radius.md,
  },
})
