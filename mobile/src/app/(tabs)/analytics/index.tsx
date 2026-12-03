import { useRef, useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { AnalyticsScopeSheet } from '@/components/analytics/AnalyticsScopeSheet'
import { AnalyticsSectionContent } from '@/components/analytics/AnalyticsSectionContent'
import { AnalyticsTabs } from '@/components/analytics/AnalyticsTabs'
import { ExpertAnalyticsView } from '@/components/analytics/ExpertAnalyticsView'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { AppHeader } from '@/components/layout/AppHeader'
import { TAB_BAR_OVERLAP } from '@/components/layout/BottomTabBar'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { useAnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useAuthStore } from '@/stores/authStore'
import { getVietnamDate } from '@/utils/date.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Qua ngày mới thì số đàn chim theo ngày tải lại
const CLOCK_INTERVAL_MS = 60 * 1000
const SKELETON_BLOCKS = [44, 36, 280]

/** Phân tích – một màn như trang Phân tích của web: thanh trên là phạm vi Farm › Nhà › Zone (chạm mở sheet chọn), ba nhóm
 * Môi trường · Vận hành thiết bị · So sánh nhà, mỗi nhóm một hàng chip mục con và mỗi lần chỉ hiện một mục
 * (ANALYTICS-FR-001…015, EXPERT-FR-005/006, đặc tả "Menu Phân tích") */
function AnalyticsOperationsView() {
  const palette = usePalette()
  // Mở từ lối tắt (Trang chủ, màn nhà, Tài khoản…) thì có nút ‹ quay về
  const returnBack = useReturnBack()
  // Đổi ngôn ngữ thì dựng lại cả màn (key = ngôn ngữ) để mọi chữ ra đúng ngôn ngữ
  const language = useLanguage()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const today = getVietnamDate(now)
  const scope = useAnalyticsScope()
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const [isScopeSheetOpen, setScopeSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const house = scope.house
  // So sánh nhà so mọi nhà của một farm: thanh trên chỉ là tên farm, chọn được farm, không chọn nhà và Zone (như web)
  const isFarmOnly = scope.tab === 'houses'
  // Dòng nhỏ trên tên nhà: farm (thuộc từ 2 farm) và Zone đang xem
  const caption = isFarmOnly
    ? t('So sánh mọi nhà của trang trại')
    : [scope.hasMultipleFarms ? scope.farm?.name : undefined, scope.focusZone?.name].filter(Boolean).join(' · ')
  const headerTitle = isFarmOnly ? (scope.farm?.name ?? t('Phân tích')) : (house?.name ?? t('Phân tích'))
  const canOpenScope = isFarmOnly ? scope.hasMultipleFarms : Boolean(house)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (scope.isLoading) {
      return (
        <View style={styles.content}>
          {SKELETON_BLOCKS.map((height, index) => (
            <Skeleton key={index} width="100%" height={height} radius={index < 2 ? Radius.full : Radius.lg} delayMs={index * 75} />
          ))}
        </View>
      )
    }
    if (scope.isError) {
      return (
        <View style={styles.content}>
          <EmptyState
            message={t('Không tải được')}
            actionLabel={t('Thử lại')}
            onAction={() => refetchVisibleQueries(queryClient)}
          />
        </View>
      )
    }
    if (!scope.farm) {
      return (
        <View style={styles.content}>
          <EmptyState message={t('Bạn chưa có trang trại nào')} />
        </View>
      )
    }
    // So sánh nhà vẫn mở được với farm chưa có nhà (thẻ so sánh tự báo "chưa có nhà yến") để còn đổi farm hoặc nhóm khác
    if (!house && !isFarmOnly) {
      return (
        <View style={styles.content}>
          <EmptyState message={t('Farm chưa có nhà yến')} />
        </View>
      )
    }

    return (
      // Ô kết luận của báo cáo: ô đang nhập tự cuộn lên trên bàn phím
      <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // Hàng nhóm + chip mục con dính đầu màn khi cuộn
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingBottom: TAB_BAR_OVERLAP + Spacing.lg }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        <AnalyticsTabs scope={scope} />
        <View style={styles.section}>
          <AnalyticsSectionContent
            scope={scope}
            today={today}
            onOpenHouse={houseId => {
              scope.selectHouse(houseId)
              scope.selectTab('env')
              scrollRef.current?.scrollTo({ y: 0, animated: true })
            }}
          />
        </View>
      </KeyboardAwareScrollView>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      {/* Tên nhà ▾ là nút phạm vi: dòng nhỏ phía trên là farm và Zone; chạm mở sheet chọn Farm › Nhà › Zone */}
      <AppHeader
        onBack={returnBack}
        leading={
          <HeaderPicker
            title={headerTitle}
            caption={(isFarmOnly || house) && caption ? caption : undefined}
            onPress={canOpenScope ? () => setScopeSheetOpen(true) : undefined}
            accessibilityLabel={
              isFarmOnly
                ? scope.hasMultipleFarms
                  ? t('{farm}, bấm để đổi trang trại', { farm: headerTitle })
                  : headerTitle
                : house
                  ? t('{house}, {caption}, bấm để đổi trang trại, nhà, Zone', { house: house.name, caption })
                  : t('Phân tích')
            }
          />
        }
      />
      {renderBody()}
      <AnalyticsScopeSheet
        scope={scope}
        visible={isScopeSheetOpen}
        isFarmOnly={isFarmOnly}
        onClose={() => setScopeSheetOpen(false)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  section: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
})

// Chuyên gia có màn Phân tích riêng (tab Kiểm chứng, Đàn chim, Môi trường, Điều khiển, Sản lượng, nút Báo cáo — user, 03/12/2026);
// chủ trại, kỹ thuật viên dùng màn theo nhóm như web
export default function AnalyticsScreen() {
  const user = useAuthStore(state => state.user)
  return canPerform(user, 'viewExpertQueue') ? <ExpertAnalyticsView /> : <AnalyticsOperationsView />
}
