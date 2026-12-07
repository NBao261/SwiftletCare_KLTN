import { Alert, type StyleProp, type ViewStyle } from 'react-native'
import { router } from 'expo-router'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/hooks/auth/useLogout'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

interface LogoutButtonProps {
  variant?: 'secondary' | 'link'
  style?: StyleProp<ViewStyle>
}

// Nút đăng xuất dùng chung (tab Tài khoản, màn đổi mật khẩu tạm): chữ xanh lá (user, 06/12/2026), hỏi lại trước khi thu hồi phiên
// (AUTH-FR-006)
export function LogoutButton({ variant = 'secondary', style }: LogoutButtonProps) {
  const palette = usePalette()
  const logout = useLogout()

  const confirmLogout = () => {
    Alert.alert(t('Đăng xuất'), t('Bạn có chắc muốn đăng xuất khỏi thiết bị này?'), [
      { text: t('Huỷ'), style: 'cancel' },
      {
        text: t('Đăng xuất'),
        style: 'destructive',
        onPress: () => logout.mutate(undefined, { onSettled: () => router.replace('/(auth)/login') }),
      },
    ])
  }

  return (
    <Button
      variant={variant}
      label={t('Đăng xuất')}
      color={palette.houseHealthy}
      onPress={confirmLogout}
      loading={logout.isPending}
      style={style}
    />
  )
}
