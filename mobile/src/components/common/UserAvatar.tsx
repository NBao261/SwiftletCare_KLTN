import { StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { Text } from '@/components/ui/text'
import { Radius } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { getInitials } from '@/utils/name.utils'

const AVATAR_SIZE = 44

// Ảnh đại diện tròn của người đăng nhập; chưa có ảnh thì chữ cái đầu trên nền Lime. Dùng ở đầu Trang chủ của mọi vai trò
export function UserAvatar() {
  const palette = usePalette()
  const user = useAuthStore(state => state.user)

  if (user?.avatar_url) return <Image source={{ uri: user.avatar_url }} style={styles.avatar} accessible={false} />
  return (
    <View style={[styles.avatar, styles.initials, { backgroundColor: palette.primary }]}>
      <Text variant="body" weight="bold" color={palette.onPrimary}>
        {getInitials(user?.full_name ?? '')}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: { width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: Radius.full },
  initials: { alignItems: 'center', justifyContent: 'center' },
})
