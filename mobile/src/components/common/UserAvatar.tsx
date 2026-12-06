import { Platform, StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { Text } from '@/components/ui/text'
import { Radius } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { getInitials } from '@/utils/name.utils'

// Cỡ avatar: nhỏ ở đầu Trang chủ, lớn ở đầu trang Tài khoản — cùng một kiểu để hai nơi không lệch màu (user, 06/12/2026)
const AVATAR_SIZES = { small: 44, large: 80 } as const
type AvatarSize = keyof typeof AVATAR_SIZES
const INITIALS_VARIANT = { small: 'body', large: 'title' } as const
// Bóng đổ cho avatar nổi khỏi dải Lime của Trang chủ
const SHADOW_OPACITY = 0.28
const SHADOW_RADIUS = 6
const SHADOW_OFFSET_Y = 3
const ANDROID_ELEVATION = 5
// Dải sáng chạy từ góc trên trái, tắt hẳn ở 65% đường chéo
const HIGHLIGHT_STOPS = [0, 0.65] as const

interface UserAvatarProps {
  size?: AvatarSize
}

// Ảnh đại diện tròn của người đăng nhập, nổi bằng bóng đổ; chưa có ảnh thì chữ cái đầu màu Lime trên nền Ink loang sáng ở góc trên trái
// (user, 06/12/2026). Một component cho đầu Trang chủ (nhỏ) và đầu trang Tài khoản (lớn) của mọi vai trò. Report 3 không có yêu cầu đổi
// ảnh đại diện nên không có nút sửa
export function UserAvatar({ size = 'small' }: UserAvatarProps) {
  const dimension = AVATAR_SIZES[size]
  const palette = usePalette()
  const user = useAuthStore(state => state.user)
  const shadowStyle = Platform.select({
    android: { elevation: ANDROID_ELEVATION },
    default: {
      shadowColor: palette.avatarShadow,
      shadowOpacity: SHADOW_OPACITY,
      shadowRadius: SHADOW_RADIUS,
      shadowOffset: { width: 0, height: SHADOW_OFFSET_Y },
    },
  })

  return (
    <View
      style={[styles.avatar, shadowStyle, { width: dimension, height: dimension, backgroundColor: palette.inverse }]}
      accessible={false}
    >
      {user?.avatar_url ? (
        <Image source={{ uri: user.avatar_url }} style={styles.fill} accessible={false} />
      ) : (
        <>
          <LinearGradient
            colors={[palette.avatarHighlight, palette.avatarHighlightClear]}
            locations={HIGHLIGHT_STOPS}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.fill}
          />
          <Text variant={INITIALS_VARIANT[size]} weight="bold" color={palette.primary}>
            {getInitials(user?.full_name ?? '')}
          </Text>
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: {
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: Radius.full },
})
