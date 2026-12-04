import { StyleSheet, View } from 'react-native'
import { Redirect } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { NotificationSettingsContent } from '@/components/alert/NotificationSettingsContent'
import { FormKeyboardToolbar, FORM_KEYBOARD_BOTTOM_OFFSET } from '@/components/common/FormKeyboardToolbar'
import { AppHeader } from '@/components/layout/AppHeader'
import { Spacing } from '@/constants/theme'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

/**
 * Cài đặt thông báo — màn riêng ở stack gốc (không thanh tab), mở từ ⚙ của tab Cảnh báo, ⚙ của chuông và tab Tài khoản: kênh Push,
 * Telegram, giờ yên lặng, liên kết bot, kênh theo mức cảnh báo (ALERT-FR-005, 006, 013). Chủ trại và kỹ thuật viên nhận cảnh báo
 * ngoài app; chuyên gia thì không (M-10)
 */
export default function NotificationSettingsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)

  if (!canPerform(user, 'editNotificationSettings')) return <Redirect href="/(tabs)/home" />

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Cài đặt thông báo')} onBack={goBack} />
      <KeyboardAwareScrollView
        bottomOffset={FORM_KEYBOARD_BOTTOM_OFFSET}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.lg + insets.bottom }]}
      >
        <NotificationSettingsContent />
      </KeyboardAwareScrollView>
      {/* Ô giờ yên lặng dùng bàn phím số: iOS không có phím đóng, thanh "Xong" đóng bàn phím */}
      <FormKeyboardToolbar />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
})
