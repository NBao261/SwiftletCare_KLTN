import { useRef, useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { AnalyticsScopeSheet } from '@/components/analytics/AnalyticsScopeSheet'
import { AnalyticsSectionContent } from '@/components/analytics/AnalyticsSectionContent'
import { AnalyticsTabs } from '@/components/analytics/AnalyticsTabs'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { useAnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { getVietnamDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

// Qua ngày mới thì số đàn chim theo ngày tải lại
const CLOCK_INTERVAL_MS = 60 * 1000
const SKELETON_BLOCKS = [44, 36, 280]

/** Phân tích của kỹ thuật viên (M-15): kỹ thuật viên không có tab Phân tích, màn này mở từ màn nhà, thu hoạch, chi tiết cảnh báo
 * và thông báo báo cáo (route house-analytics, ngoài các tab, có nút ‹). Chỉ các nhà được giao; mục theo quyền của kỹ thuật viên
 * (không So sánh nhà, không Gợi ý hệ số, không Kiểm chứng). Màn riêng của kỹ thuật viên, dùng chung các khối của Phân tích */
export function TechnicianAnalyticsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const queryClient = useQueryClient()
  const now = useNow(CLOCK_INTERVAL_MS)
  const today = getVietnamDate(now)
  const scope = useAnalyticsScope()
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const [isScopeSheetOpen, setScopeSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const house = scope.house
  // Dòng nhỏ trên tên nhà: farm (khi được giao nhà ở từ 2 farm) và Zone đang xem
  const caption = [scope.hasMultipleFarms ? scope.farm?.name : undefined, scope.focusZone?.name].filter(Boolean).join(' · ')
  const headerTitle = house?.name ?? t('Phân tích')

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
            <Skeleton
              key={index}
              width="100%"
              height={height}
              radius={index < 2 ? Radius.full : Radius.lg}
              delayMs={index * 75}
            />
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
    if (!scope.farm || !house) {
      return (
        <View style={styles.content}>
          <EmptyState message={t('Bạn chưa được giao nhà nào')} />
        </View>
      )
    }

    return (
      // Ô nhập trong khối báo cáo tự cuộn lên trên bàn phím
      <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // Hàng nhóm + mục con dính đầu màn khi cuộn
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.lg }}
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
      {/* Tên nhà ▾: chạm mở sheet chọn nhà được giao và Zone */}
      <AppHeader
        onBack={goBack}
        leading={
          <HeaderPicker
            title={headerTitle}
            caption={house && caption ? caption : undefined}
            onPress={house ? () => setScopeSheetOpen(true) : undefined}
            accessibilityLabel={
              house ? t('{house}, {caption}, bấm để đổi trang trại, nhà, Zone', { house: house.name, caption }) : t('Phân tích')
            }
          />
        }
      />
      {renderBody()}
      <AnalyticsScopeSheet scope={scope} visible={isScopeSheetOpen} isFarmOnly={false} onClose={() => setScopeSheetOpen(false)} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  section: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
})
