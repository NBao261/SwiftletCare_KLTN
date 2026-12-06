import { useState } from 'react'
import { Alert as NativeAlert, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BellSlashIcon, ChecksIcon, GearSixIcon, TrashIcon } from 'phosphor-react-native'
import { AppHeader } from '@/components/layout/AppHeader'
import { NotificationInboxList } from '@/components/notification/NotificationInboxList'
import { BellAlertList } from '@/components/notification/BellAlertList'
import { ActionMenuSheet, type MenuAction } from '@/components/farm/ActionMenuSheet'
import { IconButton } from '@/components/ui/icon-button'
import { Toast } from '@/components/ui/toast'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Spacing } from '@/constants/theme'
import { useBellCounts } from '@/hooks/notification/useBellCounts'
import { useDeleteReadNotifications } from '@/hooks/notification/useDeleteReadNotifications'
import { useMarkAllNotificationsRead } from '@/hooks/notification/useMarkAllNotificationsRead'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

type BellSection = 'notifications' | 'alerts'

/** Chuông: màn riêng ở stack gốc, ngoài các tab (thanh tab ẩn, tab Tài khoản không giữ màn này). Hai mục — Thông báo (hộp thư
 * trong app, EXPERT-FR-007/009) và Cảnh báo (chưa xác nhận, ALERT-FR-009), mỗi mục một số; số trên chuông là tổng hai số.
 * Param section=alerts mở thẳng mục Cảnh báo. Nút ‹ quay về màn đã mở chuông */
export default function NotificationsScreen() {
  const palette = usePalette()
  const goBack = useGoBackOrHome()
  const { section: initialSection } = useLocalSearchParams<{ section?: string }>()
  const [section, setSection] = useState<BellSection>(initialSection === 'alerts' ? 'alerts' : 'notifications')
  const user = useAuthStore(state => state.user)
  const counts = useBellCounts()
  const markAllRead = useMarkAllNotificationsRead()
  const deleteRead = useDeleteReadNotifications()
  // Mục Cảnh báo: chưa xác nhận (chủ trại, kỹ thuật viên) hoặc chờ kết luận (chuyên gia)
  const hasAlertSection = canPerform(user, 'acknowledgeAlert') || canPerform(user, 'viewExpertQueue')
  const shownSection: BellSection = hasAlertSection ? section : 'notifications'
  const [isMenuOpen, setMenuOpen] = useState(false)
  const toast = useToastMessage()
  const insets = useSafeAreaInsets()

  // Bảng thao tác của nút bánh răng: cài đặt kênh (chỉ ai chọn kênh được — chuyên gia không có, M-10), đọc hết, xoá đã đọc
  const menuActions: MenuAction[] = [
    ...(canPerform(user, 'editNotificationSettings')
      ? [
          {
            icon: BellSlashIcon,
            label: t('Cài đặt thông báo'),
            caption: t('Kênh nhận theo mức độ, giờ im lặng'),
            onPress: () => router.push('/notification-settings'),
          },
        ]
      : []),
    {
      icon: ChecksIcon,
      label: t('Đánh dấu đã đọc tất cả'),
      caption:
        counts.notificationCount > 0
          ? t('{count} thông báo chưa đọc', { count: counts.notificationCount })
          : t('Không còn thông báo chưa đọc'),
      onPress: () => {
        if (counts.notificationCount === 0) return
        markAllRead.mutate(undefined, {
          onSuccess: () => toast.show(t('Đã đánh dấu đọc tất cả')),
          onError: () => toast.show(t('Chưa đánh dấu được, thử lại')),
        })
      },
    },
    // Xoá mọi thông báo đã đọc (DELETE /notifications/read); thông báo chưa đọc giữ nguyên. Hỏi lại trước vì không hoàn tác được
    {
      icon: TrashIcon,
      label: t('Xoá thông báo đã đọc'),
      caption: t('Thông báo chưa đọc vẫn giữ'),
      onPress: () =>
        NativeAlert.alert(t('Xoá mọi thông báo đã đọc?'), t('Không khôi phục lại được.'), [
          { text: t('Huỷ'), style: 'cancel' },
          {
            text: t('Xoá'),
            style: 'destructive',
            onPress: () =>
              deleteRead.mutate(undefined, {
                // Số backend trả về gồm cả thông báo về cảnh báo (không hiện ở mục này) nên không báo số
                onSuccess: () => toast.show(t('Đã xoá thông báo đã đọc')),
                onError: () => toast.show(t('Chưa xoá được, thử lại')),
              }),
          },
        ]),
    },
  ]

  if (!canPerform(user, 'viewBell')) return <Redirect href="/(tabs)/home" />

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        title={t('Thông báo')}
        onBack={goBack}
        right={<IconButton icon={GearSixIcon} label={t('Tuỳ chọn thông báo')} onPress={() => setMenuOpen(true)} />}
      />
      {hasAlertSection && (
        <View style={styles.sections}>
          {/* Thanh tab gạch chân dùng chung (components/ui/underline-tabs); số việc còn chờ là ô cam trên tab */}
          <UnderlineTabs
            options={[
              { id: 'notifications', label: t('Thông báo'), count: counts.notificationCount },
              { id: 'alerts', label: t('Cảnh báo'), count: counts.alertCount },
            ]}
            selectedId={section}
            onSelect={setSection}
            accessibilityLabel={t('Mục của chuông')}
          />
        </View>
      )}
      {shownSection === 'notifications' ? <NotificationInboxList /> : <BellAlertList />}
      <ActionMenuSheet visible={isMenuOpen} title={t('Thông báo')} actions={menuActions} onClose={() => setMenuOpen(false)} />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sections: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, paddingBottom: Spacing.sm },
})
