import { Alert, ScrollView, StyleSheet, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Constants from 'expo-constants'
import {
  ArrowCounterClockwiseIcon,
  BellIcon,
  BellRingingIcon,
  EnvelopeSimpleIcon,
  GlobeIcon,
  IdentificationBadgeIcon,
  InfoIcon,
  KeyIcon,
  PhoneIcon,
  ShieldCheckIcon,
  ShieldIcon,
  TrashIcon,
} from 'phosphor-react-native'
import { LogoutButton } from '@/components/auth/LogoutButton'
import { HomeSection } from '@/components/home/HomeSection'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { ExpertActivityCard } from '@/components/profile/ExpertActivityCard'
import { LanguageFlag } from '@/components/profile/LanguageFlag'
import { UserAvatar } from '@/components/common/UserAvatar'
import { ProfileRow } from '@/components/profile/ProfileRow'
import { PushDeviceRow } from '@/components/profile/PushDeviceRow'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { Spacing } from '@/constants/theme'
import { useCancelAccountDeletion } from '@/hooks/auth/useCancelAccountDeletion'
import { useRequestAccountDeletion } from '@/hooks/auth/useRequestAccountDeletion'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import type { Language } from '@/stores/languageStore'
import type { User } from '@/types'
import { getDaysLeft, getDeletionDeadline } from '@/utils/account.utils'
import { getSettingsErrorMessage } from '@/utils/apiError.utils'
import { formatDate } from '@/utils/date.utils'
import { getRoleLabel } from '@/utils/label.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Số ngày còn lại tới hạn xử lý yêu cầu xoá: cập nhật mỗi giờ là đủ
const HOUR_MS = 60 * 60 * 1000

interface ProfileBasicContentProps {
  user: User | null
  language: Language
  isSwitching: boolean
  onSwitchLanguage: () => void
  bottomPadding: number
}

// Trang Tài khoản cơ bản cho role chưa có trang đầy đủ (Domain Expert, Farm Technician) — cùng khung OwnerProfileContent (UserAvatar,
// ProfileRow, LanguageFlag, Privacy): hồ sơ, thẻ Hoạt động chuyên gia nổi bật ngay dưới (chuyên gia), thông tin tài khoản, thông báo trong app, nhận push trên máy này (kỹ thuật
// viên, ALERT-FR-002), đổi mật khẩu và yêu cầu xoá tài khoản (AUTH-FR-012), ngôn ngữ, đăng xuất
export function ProfileBasicContent({ user, language, isSwitching, onSwitchLanguage, bottomPadding }: ProfileBasicContentProps) {
  const palette = usePalette()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const canViewActivity = canPerform(user, 'viewExpertActivity')
  const canReceivePush = canPerform(user, 'editNotificationSettings')
  const canViewBell = canPerform(user, 'viewBell')
  const toast = useToastMessage()
  const requestDeletion = useRequestAccountDeletion()
  const cancelDeletion = useCancelAccountDeletion()
  const now = useNow(HOUR_MS)
  // Trạng thái yêu cầu xoá lấy từ User của phiên (deletion_requested_at, AUTH-FR-012, §6.14)
  const deletionRequestedAt = user?.deletion_requested_at ?? null

  // Kỹ thuật viên và chuyên gia không là chủ farm nên câu hỏi không nhắc chuyển farm như trang của chủ trại
  const confirmDeletionRequest = () => {
    Alert.alert(
      t('Yêu cầu xoá tài khoản'),
      t('Quản trị viên sẽ xoá tài khoản và dữ liệu cá nhân của bạn trong 30 ngày. Gửi yêu cầu?'),
      [
        { text: t('Huỷ'), style: 'cancel' },
        {
          text: t('Gửi yêu cầu'),
          style: 'destructive',
          onPress: () =>
            requestDeletion.mutate(undefined, {
              onSuccess: () => toast.show(t('Đã gửi yêu cầu xoá tài khoản')),
              onError: error => toast.show(getSettingsErrorMessage(error, { 409: t('Bạn đã có yêu cầu xoá đang chờ xử lý') })),
            }),
        },
      ],
    )
  }

  const confirmCancelDeletion = () => {
    Alert.alert(t('Huỷ yêu cầu xoá tài khoản'), t('Tài khoản sẽ tiếp tục hoạt động như bình thường. Huỷ yêu cầu?'), [
      { text: t('Không'), style: 'cancel' },
      {
        text: t('Huỷ yêu cầu'),
        onPress: () =>
          cancelDeletion.mutate(undefined, {
            onSuccess: () => toast.show(t('Đã huỷ yêu cầu xoá tài khoản')),
            onError: error => toast.show(getSettingsErrorMessage(error, { 409: t('Không có yêu cầu xoá nào đang chờ') })),
          }),
      },
    ])
  }

  return (
    <>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.lg, paddingBottom: bottomPadding }]}
      >
        {/* Hồ sơ: ảnh đại diện, họ tên, vai trò — đồng bộ với OwnerProfileContent */}
        <View style={styles.identity}>
          <UserAvatar size="large" />
          <Text variant="heading" weight="semiBold" center>
            {user?.full_name || '_'}
          </Text>
          <Text variant="small" color={palette.textSecondary} center>
            {user ? getRoleLabel(user.role) : '_'}
          </Text>
        </View>

        {/* Hoạt động chuyên gia nổi bật ngay dưới thông tin cá nhân (user, 02/12/2026): tra lại lịch sử phán quyết của chính mình
          (EXPERT-FR-009) */}
        {canViewActivity && <ExpertActivityCard />}

        <Card style={styles.listCard}>
          <ProfileRow icon={EnvelopeSimpleIcon} label={t('Email')} value={user?.email || '_'} hasDivider />
          <ProfileRow icon={PhoneIcon} label={t('Điện thoại')} value={user?.phone || '_'} hasDivider />
          <ProfileRow
            icon={IdentificationBadgeIcon}
            label={t('Vai trò')}
            value={user ? getRoleLabel(user.role) : '_'}
            hasDivider
          />
          <ProfileRow
            icon={ShieldCheckIcon}
            label={t('Trạng thái tài khoản')}
            value={
              deletionRequestedAt
                ? t('Đang chờ xoá · còn {days} ngày', { days: getDaysLeft(getDeletionDeadline(deletionRequestedAt), now) })
                : t('Đang hoạt động')
            }
          />
        </Card>

        {/* Thông báo trong app (chuông) cho mọi role; cài đặt thông báo và nhận push trên máy này (ALERT-FR-002, 005) chỉ kỹ thuật
          viên — chuyên gia không nhận push, Telegram */}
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
              {canReceivePush && (
                <ProfileRow
                  icon={BellRingingIcon}
                  label={t('Cài đặt thông báo')}
                  caption={t('Push, Telegram, kênh theo mức cảnh báo')}
                  onPress={() => router.push('/notification-settings')}
                  hasDivider
                />
              )}
              {canReceivePush && <PushDeviceRow onMessage={message => Alert.alert(message)} />}
            </Card>
          </HomeSection>
        )}

        <HomeSection isCompact title={t('Bảo mật')}>
          <Card style={styles.listCard}>
            {canPerform(user, 'changePassword') && (
              <ProfileRow
                icon={KeyIcon}
                label={t('Đổi mật khẩu')}
                onPress={() => router.push('/(tabs)/profile/change-password')}
                hasDivider
              />
            )}
            {/* Đang chờ xoá thì hàng này thành "Huỷ yêu cầu" (DELETE /auth/delete-request); nút khoá khi đang gửi */}
            {deletionRequestedAt ? (
              <ProfileRow
                icon={ArrowCounterClockwiseIcon}
                label={t('Huỷ yêu cầu xoá tài khoản')}
                caption={t('Đã gửi ngày {date}, chờ quản trị viên xử lý', { date: formatDate(deletionRequestedAt) })}
                onPress={cancelDeletion.isPending ? undefined : confirmCancelDeletion}
              />
            ) : (
              <ProfileRow
                icon={TrashIcon}
                label={t('Yêu cầu xoá tài khoản')}
                caption={t('Xoá tài khoản và dữ liệu cá nhân trong 30 ngày')}
                onPress={requestDeletion.isPending ? undefined : confirmDeletionRequest}
                isDestructive
              />
            )}
          </Card>
        </HomeSection>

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
      {toast.message && <Toast message={toast.message} bottomOffset={TAB_BAR_OVERLAP + Spacing.lg} />}
    </>
  )
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, gap: Spacing.lg },
  identity: { alignItems: 'center', gap: Spacing.xs },
  listCard: { paddingVertical: Spacing.xs },
})
