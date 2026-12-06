import { StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { CaretRightIcon } from 'phosphor-react-native'
import { HomeSection } from '@/components/home/HomeSection'
import { ExpertDecisionList } from '@/components/profile/ExpertDecisionList'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePendingExpertReviewCount } from '@/hooks/expert-activity/usePendingExpertReviewCount'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { RETURN_TO_HOME } from '@/utils/navigation.utils'

// Số quyết định mới nhất hiện ngay ở Trang chủ; đủ danh sách (lọc loại, tab Chờ duyệt) ở màn Hoạt động chuyên gia
const VISIBLE_DECISIONS = 3

// Khối "Hoạt động chuyên gia" ở Trang chủ chủ trại (user, 05/12/2026 — dời từ thẻ tắt ở trang Tài khoản), như trang Lịch sử quyết định
// của web: dòng thay đổi của bạn đang chờ chuyên gia duyệt (BR-22, chạm mở tab Chờ duyệt), rồi vài quyết định mới nhất trên farm đang
// xem — loại quyết định, giờ, người quyết định (chuyên gia, hoặc bạn làm thay khi farm chưa có chuyên gia), nhà › khu vực, nội dung
// cũ → mới; chạm một dòng xem đủ. "Xem tất cả" mở màn Hoạt động chuyên gia (EXPERT-FR-009)
export function HomeExpertActivityCard() {
  const palette = usePalette()
  const farm = useCurrentFarm().farm
  const pendingQuery = usePendingExpertReviewCount(farm?._id ?? '')
  if (!farm) return null
  const pendingCount = pendingQuery.data?.total
  // Chạm dòng chờ duyệt: mở tab còn mục chờ — thay đổi tham số trước, không có thì gợi ý hệ số
  const pendingTab = (pendingQuery.data?.reviews ?? 0) === 0 && (pendingQuery.data?.proposals ?? 0) > 0 ? 'proposals' : 'reviews'
  const hasPending = (pendingCount ?? 0) > 0
  const pendingText =
    pendingCount === undefined
      ? t('Thay đổi của bạn chờ chuyên gia duyệt: _')
      : hasPending
        ? t('{count} thay đổi của bạn chờ chuyên gia duyệt', { count: pendingCount })
        : t('Không có thay đổi nào chờ chuyên gia duyệt')

  return (
    <HomeSection
      title={t('Hoạt động chuyên gia')}
      caption={farm.name}
      actionLabel={t('Xem tất cả')}
      // Luôn mở tab Quyết định (màn có thể còn mở ở tab khác từ lần trước)
      onAction={() =>
        router.push({ pathname: '/(tabs)/profile/expert-activity', params: { tab: 'decisions', returnTo: RETURN_TO_HOME } })
      }
      hasChevron
    >
      <Card
        style={styles.pendingRow}
        onPress={() =>
          router.push({ pathname: '/(tabs)/profile/expert-activity', params: { tab: pendingTab, returnTo: RETURN_TO_HOME } })
        }
        accessibilityLabel={pendingText}
        accessibilityHint={t('Mở các thay đổi chờ chuyên gia duyệt')}
      >
        <Text
          variant="body"
          weight={hasPending ? 'semiBold' : 'regular'}
          color={hasPending ? palette.alert : palette.textSecondary}
          style={styles.flex}
        >
          {pendingText}
        </Text>
        <CaretRightIcon size={16} color={palette.textSecondary} />
      </Card>
      <ExpertDecisionList farmId={farm._id} enabled maxRows={VISIBLE_DECISIONS} />
    </HomeSection>
  )
}

const styles = StyleSheet.create({
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
})
