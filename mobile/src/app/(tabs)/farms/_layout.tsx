import { Stack } from 'expo-router'
import { usePalette } from '@/hooks/theme/usePalette'
import { getScreenInstanceId } from '@/utils/navigation.utils'

// Mở thẳng Màn B (từ Trang chủ hoặc lần sau vào tab) thì Màn A vẫn nằm dưới, nút ‹ luôn về danh sách nhà
export const unstable_settings = { anchor: 'index' }

/** Tab Trang trại: Màn A danh sách nhà yến của farm → Màn B một nhà (camera + cảm biến); thanh tab vẫn hiện */
export default function FarmsLayout() {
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
      <Stack.Screen name="houses/[farmId]" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="[houseId]/index" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="[houseId]/settings" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="[houseId]/info" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="farm-settings" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="farm-create" dangerouslySingular={getScreenInstanceId} />
      <Stack.Screen name="farm-members" dangerouslySingular={getScreenInstanceId} />
    </Stack>
  )
}
