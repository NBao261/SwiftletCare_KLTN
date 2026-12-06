import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { BellButton } from '@/components/common/BellButton'
import { UserAvatar } from '@/components/common/UserAvatar'
import { AppHeader } from '@/components/layout/AppHeader'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { t } from '@/utils/i18n.utils'

// Đầu Trang chủ: ảnh đại diện + tên bên trái (bấm mở trang Tài khoản); thông báo bên phải
// isTransparent: nền trong suốt để thấy dải loang phía sau (HomeGlowTop ở Trang chủ của cả ba vai trò)
export function HomeHeader({ isTransparent = false }: { isTransparent?: boolean }) {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)

  return (
    <AppHeader
      backgroundColor={isTransparent ? palette.backgroundClear : undefined}
      leading={
        // Bấm ảnh hoặc tên: chuyển sang tab Tài khoản (navigate như các link chuyển tab khác), mốc thời gian để trang cuộn về đầu
        <PressableScale
          style={styles.user}
          onPress={() => router.navigate({ pathname: '/(tabs)/profile', params: { scrollToTopAt: String(Date.now()) } })}
          accessibilityRole="button"
          accessibilityLabel={t('Mở trang Tài khoản')}
        >
          <UserAvatar />
          <Text variant="body" weight="bold" numberOfLines={1} style={styles.name}>
            {user?.full_name || '_'}
          </Text>
        </PressableScale>
      }
      right={
        <View style={styles.actions}>
          <BellButton />
        </View>
      }
    />
  )
}

const styles = StyleSheet.create({
  user: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  // flex 1 + minWidth 0: tên dài thì cắt "…", không đẩy các nút bên phải
  name: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: Spacing.sm },
})
