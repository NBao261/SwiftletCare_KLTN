import { Alert, ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Constants from 'expo-constants'
import {
  BellIcon,
  ClockCounterClockwiseIcon,
  EnvelopeSimpleIcon,
  GlobeIcon,
  IdentificationBadgeIcon,
  InfoIcon,
  KeyIcon,
  PhoneIcon,
  ShieldCheckIcon,
  ShieldIcon,
} from 'phosphor-react-native'
import { LogoutButton } from '@/components/auth/LogoutButton'
import { HomeSection } from '@/components/home/HomeSection'
import { LanguageFlag } from '@/components/profile/LanguageFlag'
import { ProfileAvatar } from '@/components/profile/ProfileAvatar'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { PushDeviceRow } from '@/components/profile/PushDeviceRow'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { Language } from '@/stores/languageStore'
import type { User } from '@/types'
import { getRoleLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

interface ProfileBasicContentProps {
  user: User | null
  language: Language
  isSwitching: boolean
  onSwitchLanguage: () => void
  bottomPadding: number
}

// Trang Tài khoản cơ bản cho role chưa có trang đầy đủ (Domain Expert, Farm Technician) — cùng khung OwnerProfileContent (ProfileAvatar,
// ProfileRow, LanguageFlag, Privacy): hồ sơ, hoạt động chuyên gia (chuyên gia), thông báo trong app, nhận push trên máy này (kỹ thuật
// viên, ALERT-FR-002), đổi mật khẩu, ngôn ngữ, đăng xuất
export function ProfileBasicContent({ user, language, isSwitching, onSwitchLanguage, bottomPadding }: ProfileBasicContentProps) {
  const palette = usePalette()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const canViewActivity = canPerform(user, 'viewExpertActivity')
  const canReceivePush = canPerform(user, 'editNotificationSettings')
  const canViewBell = canPerform(user, 'viewBell')

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + Spacing.lg, paddingBottom: bottomPadding },
      ]}
    >
      {/* Hồ sơ: ảnh đại diện, họ tên, vai trò — đồng bộ với OwnerProfileContent */}
      <View style={styles.identity}>
        <ProfileAvatar fullName={user?.full_name} avatarUrl={user?.avatar_url} />
        <Text variant="heading" weight="semiBold" center>
          {user?.full_name || '_'}
        </Text>
        <Text variant="small" color={palette.textSecondary} center>
          {user ? getRoleLabel(user.role) : '_'}
        </Text>
      </View>

      <Card style={styles.listCard}>
        <ProfileRow icon={EnvelopeSimpleIcon} label={t('Email')} value={user?.email || '_'} hasDivider />
        <ProfileRow icon={PhoneIcon} label={t('Điện thoại')} value={user?.phone || '_'} hasDivider />
        <ProfileRow icon={IdentificationBadgeIcon} label={t('Vai trò')} value={user ? getRoleLabel(user.role) : '_'} hasDivider />
        <ProfileRow icon={ShieldCheckIcon} label={t('Trạng thái tài khoản')} value={t('Đang hoạt động')} />
      </Card>

      {/* Lịch sử quyết định của chính chuyên gia (EXPERT-FR-009), cùng màn Hoạt động chuyên gia của chủ trại */}
      {canViewActivity && (
        <HomeSection isCompact title={t('Chuyên môn')}>
          <Card style={styles.listCard}>
            <ProfileRow
              icon={ClockCounterClockwiseIcon}
              label={t('Hoạt động chuyên gia')}
              caption={t('Các kết luận cảnh báo, duyệt thay đổi và gợi ý hệ số bạn đã làm')}
              onPress={() => router.push('/(tabs)/profile/expert-activity')}
            />
          </Card>
        </HomeSection>
      )}

      {/* Thông báo trong app (chuông) cho mọi role; nhận push trên máy này (ALERT-FR-002) chỉ kỹ thuật viên — chuyên gia không nhận
          push, Telegram */}
      {(canViewBell || canReceivePush) && (
        <HomeSection isCompact title={t('Thông báo')}>
          <Card style={styles.listCard}>
            {canViewBell && (
              <ProfileRow
                icon={BellIcon}
                label={t('Thông báo trong app')}
                onPress={() => router.push('/notifications')}
                hasDivider={canReceivePush}
              />
            )}
            {canReceivePush && <PushDeviceRow onMessage={message => Alert.alert(message)} />}
          </Card>
        </HomeSection>
      )}

      {canPerform(user, 'changePassword') && (
        <HomeSection isCompact title={t('Bảo mật')}>
          <Card style={styles.listCard}>
            <ProfileRow
              icon={KeyIcon}
              label={t('Đổi mật khẩu')}
              onPress={() => router.push('/(tabs)/profile/change-password')}
            />
          </Card>
        </HomeSection>
      )}

      <HomeSection isCompact title={t('Ứng dụng')}>
        <Card style={styles.listCard}>
          <ProfileRow
            icon={GlobeIcon}
            label={t('Ngôn ngữ')}
            onPress={isSwitching ? undefined : onSwitchLanguage}
            trailing={<LanguageFlag language={language} />}
            accessibilityLabel={
              language === 'vi'
                ? 'Ngôn ngữ: Tiếng Việt. Chạm để chuyển sang English'
                : 'Language: English. Tap to switch to Tiếng Việt'
            }
            hasDivider
          />
          <ProfileRow
            icon={ShieldIcon}
            label={t('Chính sách quyền riêng tư')}
            onPress={() => router.push('/(tabs)/profile/privacy')}
            hasDivider
          />
          <ProfileRow icon={InfoIcon} label={t('Phiên bản ứng dụng')} value={Constants.expoConfig?.version ?? '_'} />
        </Card>
      </HomeSection>

      <LogoutButton />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, gap: Spacing.lg },
  identity: { alignItems: 'center', gap: Spacing.xs },
  listCard: { paddingVertical: Spacing.xs },
})
