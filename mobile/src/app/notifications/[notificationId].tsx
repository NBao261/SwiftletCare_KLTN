import { useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { ArrowRightIcon } from 'phosphor-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HomeSection } from '@/components/home/HomeSection'
import { AppHeader } from '@/components/layout/AppHeader'
import { InvitationAnswerSection } from '@/components/notification/InvitationAnswerSection'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { ReviewDecisionSheets } from '@/components/review/ReviewDecisionSheets'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useMarkNotificationRead } from '@/hooks/notification/useMarkNotificationRead'
import { useNotificationDetail } from '@/hooks/notification/useNotificationDetail'
import { openNotificationTarget } from '@/hooks/notification/useOpenNotification'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { humanizeChangeText } from '@/utils/account.utils'
import type { CoefficientProposal, ParameterReview } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import { buildNotificationReturnTo } from '@/utils/navigation.utils'
import { getNotificationActionLabel, getNotificationTarget } from '@/utils/notification.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'

const DETAIL_SKELETON_HEIGHT = 160
const ACTION_SKELETON_HEIGHT = 44

/** Chi tiết một thông báo (mở từ chuông): đủ tiêu đề, nội dung, thời gian; cuối thẻ là nút mở thẳng việc của thông báo — mục duyệt
 * thay đổi, gợi ý hệ số mở luôn sheet quyết định của đúng mục đó ngay trên trang này; cảnh báo, phiếu công việc, báo cáo, ngày, luật
 * thời tiết, mùa vụ mở màn của đúng mục đó; lời mời vào farm có nút Chấp nhận / Từ chối ngay trên thẻ. Quyết định của chuyên gia kèm
 * mục Hoạt động chuyên gia ngay bên dưới. Mở trang là đánh
 * dấu đã đọc. Màn riêng ở stack gốc, ngoài các tab nên thanh tab ẩn */
export default function NotificationDetailScreen() {
  const palette = usePalette()
  const goBack = useGoBackOrHome()
  const insets = useSafeAreaInsets()
  const { notificationId = '' } = useLocalSearchParams<{ notificationId?: string }>()
  const user = useAuthStore(state => state.user)
  const detail = useNotificationDetail(notificationId)
  // Farm đang chọn, như màn Hoạt động chuyên gia (thông báo không ghi farm)
  const { farm, farms } = useCurrentFarm()
  const notification = detail.notification
  const target = notification ? getNotificationTarget(notification) : null
  // Mục duyệt, gợi ý hệ số: tìm đúng mục trong danh sách còn chờ của các farm (API không có lấy một mục theo id)
  const isDecisionTarget = target?.kind === 'expertQueue'
  const decisions = useFarmsPendingDecisions(
    farms.map(item => item._id),
    isDecisionTarget,
  )
  const pendingReview =
    notification?.ref?.kind === 'parameter_review'
      ? decisions.reviews.find(review => review._id === notification.ref?.id)
      : undefined
  const pendingProposal =
    notification?.ref?.kind === 'coefficient_proposal'
      ? decisions.proposals.find(proposal => proposal._id === notification.ref?.id)
      : undefined
  const isDecisionLoading = decisions.isReviewsLoading || decisions.isProposalsLoading
  const [openedReview, setOpenedReview] = useState<ParameterReview | null>(null)
  const [openedProposal, setOpenedProposal] = useState<CoefficientProposal | null>(null)
  const toast = useToastMessage()
  const markRead = useMarkNotificationRead()
  const markNotificationRead = markRead.mutate
  // Mỗi lần mở trang chỉ gửi đánh dấu đã đọc một lần
  const hasMarkedRead = useRef(false)

  useEffect(() => {
    if (!notification || notification.read_at || hasMarkedRead.current) return
    hasMarkedRead.current = true
    markNotificationRead(notification._id)
  }, [notification, markNotificationRead])

  if (!canPerform(user, 'viewBell')) return <Redirect href="/(tabs)/home" />

  // Nút cuối thẻ: mở thẳng việc của thông báo
  const renderAction = () => {
    if (!notification || !target) return null
    if (isDecisionTarget) {
      if (isDecisionLoading) return <Skeleton width="100%" height={ACTION_SKELETON_HEIGHT} radius={Radius.full} />
      if (pendingReview) {
        return (
          <Button
            label={t('Mở mục duyệt')}
            size="md"
            trailingIcon={ArrowRightIcon}
            onPress={() => setOpenedReview(pendingReview)}
            style={styles.linkButton}
          />
        )
      }
      if (pendingProposal) {
        return (
          <Button
            label={t('Mở gợi ý hệ số')}
            size="md"
            trailingIcon={ArrowRightIcon}
            onPress={() => setOpenedProposal(pendingProposal)}
            style={styles.linkButton}
          />
        )
      }
      return (
        <Text variant="small" color={palette.textSecondary} style={styles.linkButton}>
          {t('Mục này đã được xử lý')}
        </Text>
      )
    }
    // Quyết định của chuyên gia: hoạt động hiện ngay bên dưới nên không có nút
    if (target.kind === 'expertActivity') return null
    // Lời mời vào farm: Chấp nhận / Từ chối ngay tại đây, như web
    if (target.kind === 'invitation') return <InvitationAnswerSection invitationId={target.invitationId} onDone={toast.show} />

    // Mùa vụ: chuyên gia viết kết luận ở thẻ chu kỳ của màn Thu hoạch
    const label =
      target.kind === 'harvestCycle' && canPerform(user, 'writeConclusion')
        ? t('Mở mùa vụ để viết kết luận')
        : getNotificationActionLabel(target)
    if (!label) return null
    return (
      <Button
        label={label}
        size="md"
        trailingIcon={ArrowRightIcon}
        onPress={() => openNotificationTarget(target, buildNotificationReturnTo(notificationId))}
        style={styles.linkButton}
      />
    )
  }

  const renderBody = () => {
    if (!notification) {
      if (detail.isLoading) return <Skeleton width="100%" height={DETAIL_SKELETON_HEIGHT} radius={Radius.md} />
      if (detail.isError) {
        return <EmptyState message={t('Không tải được thông báo')} actionLabel={t('Thử lại')} onAction={detail.retry} />
      }
      return (
        <EmptyState
          message={t('Không tìm thấy thông báo')}
          actionLabel={t('Về hộp thông báo')}
          onAction={() => router.navigate('/notifications')}
        />
      )
    }
    return (
      <>
        <Card style={styles.card}>
          {/* Tiêu đề gọn, cỡ tên khối — không dùng cỡ tiêu đề màn */}
          <Text variant="heading" weight="semiBold">
            {translateNotificationText(notification.title)}
          </Text>
          {/* Thời gian; nơi xảy ra (khu vực, nhà) backend ghi sẵn trong nội dung nên không lặp lại ở đây */}
          <Text variant="small" color={palette.textSecondary}>
            {formatDateTime(notification.created_at)}
          </Text>
          <View style={[styles.divider, { backgroundColor: palette.divider }]} />
          {/* Nội dung backend có thể ghi mã trường ("humidity_min 75 → 80"): đổi sang tên chỉ số kèm đơn vị */}
          <Text variant="body">{translateNotificationText(humanizeChangeText(notification.body))}</Text>
          {renderAction()}
        </Card>
        {/* Quyết định của chuyên gia: lịch sử hoạt động hiện ngay bên dưới, dòng của thông báo này có nhãn riêng */}
        {notification.ref?.kind === 'expert_decision' && (
          <HomeSection isCompact title={t('Hoạt động chuyên gia')}>
            {farm ? (
              <ExpertDecisionList farmId={farm._id} enabled highlightedId={notification.ref.id} />
            ) : (
              <EmptyState message={t('Chưa có farm')} />
            )}
          </HomeSection>
        )}
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Chi tiết thông báo')} onBack={goBack} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.lg + insets.bottom }]}
      >
        {renderBody()}
      </ScrollView>
      <ReviewDecisionSheets
        review={openedReview}
        proposal={openedProposal}
        onCloseReview={() => setOpenedReview(null)}
        onCloseProposal={() => setOpenedProposal(null)}
        onDone={toast.show}
        returnTo={buildNotificationReturnTo(notificationId)}
      />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  card: { gap: Spacing.sm },
  divider: { height: BorderWidth.hairline, marginVertical: Spacing.xs },
  linkButton: { marginTop: Spacing.sm },
})
