import { Stack } from 'expo-router'
import { usePalette } from '@/hooks/theme/usePalette'
import { getScreenInstanceId } from '@/utils/navigation.utils'

// Mở thẳng một màn con (từ thông báo) thì trang Tài khoản vẫn nằm dưới, nút ‹ luôn về trang Tài khoản
export const unstable_settings = { anchor: 'index' }

/** Tab Tài khoản: trang chính → các màn con (thành viên, đổi mật khẩu, hoạt động chuyên gia…); thanh tab vẫn hiện, trừ màn Hoạt
 * động chuyên gia (BottomTabBar). Chuông không ở đây mà là màn riêng ở stack gốc (app/notifications) */
export default function ProfileLayout() {
  const palette = usePalette()

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        // Không vuốt từ mép để quay lại: chỉ nút ‹ của AppHeader mới quay lại (user, 02/12/2026)
        gestureEnabled: false,
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      {/* Mỗi màn chỉ một bản cho cùng tham số: chạm hai lần liền không chồng hai màn giống nhau */}
      <Stack.Screen name="index" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="members" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="change-password" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="expert-activity" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="privacy" dangerouslySingular={getScreenInstanceId} />
    </Stack>
  )
}
