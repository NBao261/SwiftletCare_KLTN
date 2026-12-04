import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { DecisionHistoryPanel } from '@/components/expert-decision/DecisionHistoryPanel'
import { ReviewsPanel } from '@/components/expert-decision/ReviewsPanel'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { UnderlineTabs } from '@/components/ui/underline-tabs'
import { Radius, Spacing } from '@/constants/theme'
import { usePendingExpertReviewCount } from '@/hooks/expert-activity/usePendingExpertReviewCount'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

type DecisionSection = 'history' | 'reviews'

const SKELETON_HEIGHT = 176

/** Quyết định chuyên gia của chủ trại (EXPERT-FR-009, 010, 011), như hai trang của web: "Lịch sử quyết định" (quyết định của chuyên
 * gia, gồm cả quyết định chủ trại làm thay khi trang trại chưa có chuyên gia, BR-22) và "Duyệt & đề xuất" (thay đổi tham số của chủ
 * trại chờ chuyên gia giữ hoặc hoàn tác, đề xuất hệ số mờ chờ chuyên gia duyệt; chủ trại chỉ xem). Mở từ mục "Quyết định chuyên gia"
 * ở Trang chủ và từ thông báo quyết định của chuyên gia. Chuyên gia xem quyết định của chính mình ở màn Hoạt động chuyên gia */
export default function ExpertDecisionsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const farmQuery = useCurrentFarm()
  const farm = farmQuery.farm
  const { rememberFarm } = useRememberFarmChoice()
  const [section, setSection] = useState<DecisionSection>('history')
  const [isRefreshing, setRefreshing] = useState(false)
  // Số mục còn chờ chuyên gia trên tab Duyệt & đề xuất, như số trên hai tab của web
  const pendingCount = usePendingExpertReviewCount(farm?._id ?? '').data?.total

  if (canPerform(user, 'viewExpertQueue')) return <Redirect href="/(tabs)/profile/expert-activity" />
  if (!canPerform(user, 'viewExpertActivity')) return <Redirect href="/(tabs)/home" />

  // Kéo xuống: tải lại mọi khối đang hiện
  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!farm) return <EmptyState message={t('Bạn chưa có trang trại nào')} />
    if (section === 'history') {
      return <DecisionHistoryPanel farms={farmQuery.farms} farm={farm} onSelectFarm={rememberFarm} />
    }
    return <ReviewsPanel farms={farmQuery.farms} farm={farm} onSelectFarm={rememberFarm} />
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Quyết định chuyên gia')} onBack={goBack} />
      {/* Hai phần như hai trang của web, đứng cố định dưới tiêu đề, ngoài vùng cuộn */}
      <View style={styles.tabBar}>
        <UnderlineTabs<DecisionSection>
          options={[
            { id: 'history', label: t('Lịch sử quyết định') },
            { id: 'reviews', label: t('Duyệt & đề xuất'), count: pendingCount },
          ]}
          selectedId={section}
          onSelect={setSection}
          accessibilityLabel={t('Chọn phần của màn quyết định chuyên gia')}
        />
      </View>
      <ScrollView
        // Đổi phần thì cuộn về đầu
        key={section}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  tabBar: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.sm },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})
