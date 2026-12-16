import { useCallback, useEffect, useState } from 'react'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import * as ScreenOrientation from 'expo-screen-orientation'
import { QueryClientProvider } from '@tanstack/react-query'
import { connectQueryToDeviceState, queryClient } from '@/config/queryClient'
import { useAuthStore } from '@/stores/authStore'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { StyleSheet } from 'react-native'
import { useFonts } from 'expo-font'
import { FontFamily } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { AnimatedSplash } from '@/components/layout/AnimatedSplash'
import { ConnectionBanner } from '@/components/layout/ConnectionBanner'
import { startRealtimeIfReady } from '@/services/session/localSession'
import { useAccountLanguage } from '@/hooks/i18n/useAccountLanguage'
import { getScreenInstanceId } from '@/utils/navigation.utils'

SplashScreen.preventAutoHideAsync()
// Cả app chỉ dùng chiều dọc; riêng camera toàn màn ở màn nhà xoay ngang (components/farm/CameraFullscreenModal.tsx)
ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined)
connectQueryToDeviceState()

// Font Plus Jakarta Sans — tên khoá trùng FontFamily để Typography trỏ đúng file
const FONT_FILES = {
  [FontFamily.regular]: require('@/assets/fonts/PlusJakartaSans-Regular.ttf'),
  [FontFamily.medium]: require('@/assets/fonts/PlusJakartaSans-Medium.ttf'),
  [FontFamily.semiBold]: require('@/assets/fonts/PlusJakartaSans-SemiBold.ttf'),
  [FontFamily.bold]: require('@/assets/fonts/PlusJakartaSans-Bold.ttf'),
}

export default function RootLayout() {
  const loadStoredAuth = useAuthStore(state => state.loadStoredAuth)
  // Ngôn ngữ: của tài khoản khi đã đăng nhập, của máy khi chưa
  useAccountLanguage()
  const isLoading = useAuthStore(state => state.isLoading)
  const [fontsLoaded, fontError] = useFonts(FONT_FILES)
  const palette = usePalette()
  // Lỗi nạp font thì vẫn mở app bằng font hệ thống, không kẹt ở splash
  const isReady = !isLoading && (fontsLoaded || fontError !== null)
  const [isSplashDone, setSplashDone] = useState(false)
  const handleSplashFinish = useCallback(() => setSplashDone(true), [])

  useEffect(() => {
    // Mở lại app với phiên đã lưu thì nối lại realtime (cảnh báo, badge) như lúc vừa đăng nhập
    loadStoredAuth().then(startRealtimeIfReady)
  }, [loadStoredAuth])

  // Splash gốc được AnimatedSplash ẩn khi nó vẽ xong; app dựng bên dưới ngay khi nạp xong
  return (
    <GestureHandlerRootView style={styles.root}>
      {/* Bàn phím theo từng khung hình (react-native-keyboard-controller) — khung auth nhích lên cùng nhịp bàn phím */}
      <KeyboardProvider>
        {isReady && (
          <QueryClientProvider client={queryClient}>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                // Không vuốt từ mép để quay lại: chỉ nút ‹ của AppHeader mới quay lại (user, 02/12/2026)
                gestureEnabled: false,
                contentStyle: { backgroundColor: palette.background },
              }}
            >
              {/* Không dùng header gốc của router: mỗi màn tự vẽ AppHeader (components/layout), tự chừa vùng an toàn. Mỗi màn chỉ một bản
                  cho cùng tham số (getScreenInstanceId): chạm hai lần liền không chồng hai màn giống nhau */}
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="farm/[farmId]" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="zone/[zoneId]" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="alert/[alertId]" dangerouslySingular={getScreenInstanceId} />
              {/* Chuông: màn riêng ngoài các tab (không nằm trong tab Tài khoản), thanh tab ẩn khi mở */}
              <Stack.Screen name="notifications/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="notifications/[notificationId]" dangerouslySingular={getScreenInstanceId} />
              {/* Cài đặt thông báo: mở từ ⚙ tab Cảnh báo, ⚙ chuông và tab Tài khoản */}
              <Stack.Screen name="notification-settings/index" dangerouslySingular={getScreenInstanceId} />
              {/* Đánh giá ngày (mở từ Trang chủ): ngày chờ chấm theo nhà, cảnh báo chờ quyết định */}
              <Stack.Screen name="pending-tasks/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="health/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="health/[dayId]" dangerouslySingular={getScreenInstanceId} />
              {/* Chi tiết một báo cáo sức khoẻ, như trang chi tiết báo cáo của web */}
              <Stack.Screen name="health/report/[reportId]" dangerouslySingular={getScreenInstanceId} />
              {/* Work Order sửa chữa (G-21): danh sách và chi tiết, ngoài các tab */}
              <Stack.Screen name="work-orders/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="work-orders/[workOrderId]" dangerouslySingular={getScreenInstanceId} />
              {/* Bảo trì phòng ngừa (G-22): kế hoạch đến hạn và mọi kế hoạch, ngoài các tab */}
              <Stack.Screen name="maintenance/index" dangerouslySingular={getScreenInstanceId} />
              {/* Thiết bị (FARM-FR-005, 015): mọi thiết bị của các nhà được xem, tab Cần xử lý, ngoài các tab */}
              <Stack.Screen name="devices/index" dangerouslySingular={getScreenInstanceId} />
              {/* Thu hoạch (SF-04, G-26): các lần thu của một nhà, ghi và sửa lần thu, ngoài các tab */}
              <Stack.Screen name="harvests/index" dangerouslySingular={getScreenInstanceId} />
              {/* Khuyến nghị của nhà (MF-08, G-24): chủ trại chấp nhận hoặc từ chối, ngoài các tab */}
              <Stack.Screen name="recommendations/index" dangerouslySingular={getScreenInstanceId} />
              {/* Lịch sử điều khiển tay của một tầng, trang "Xem tất cả" của màn nhà kỹ thuật viên */}
              <Stack.Screen name="override-history/[zoneId]" dangerouslySingular={getScreenInstanceId} />
              {/* Phân tích của nhà được giao (kỹ thuật viên không có tab Phân tích), mở từ màn nhà */}
              <Stack.Screen name="house-analytics/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="recommendation-rules/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="profiles/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="reports/index" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="report-detail/[reportId]" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="report-preview/[reportId]" dangerouslySingular={getScreenInstanceId} />
              {/* Kiểm chứng cảnh báo suy luận (MF-04), mở từ Trang chủ, ngoài các tab */}
              <Stack.Screen name="alert-verdicts/index" dangerouslySingular={getScreenInstanceId} />
              {/* Xem lại phiên đếm đã ghi của camera (VISION-FR-021), mở từ màn nhà và bằng chứng cảnh báo */}
              <Stack.Screen name="camera-replay/index" dangerouslySingular={getScreenInstanceId} />
              {/* Kế hoạch lắp đặt của một nhà (FARM-FR-016…021, MF-09), mở từ màn nhà và Cài đặt nhà */}
              <Stack.Screen name="installation/[houseId]" dangerouslySingular={getScreenInstanceId} />
              <Stack.Screen name="relay-log/[zoneId]" dangerouslySingular={getScreenInstanceId} />
            </Stack>
            {/* Báo mất mạng / mất kết nối máy chủ trên mọi màn, nằm ngay dưới thanh trạng thái */}
            <ConnectionBanner />
          </QueryClientProvider>
        )}
        {!isSplashDone && <AnimatedSplash isReady={isReady} onFinish={handleSplashFinish} />}
      </KeyboardProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({ root: { flex: 1 } })
