import { useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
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
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { getVietnamDate } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'

// Qua ngày mới thì số đàn chim theo ngày tải lại
const CLOCK_INTERVAL_MS = 60 * 1000
const SKELETON_BLOCKS = [44, 36, 280]

/** Phân tích của kỹ thuật viên (Report 3 §2.4, ANALYTICS-FR-001…019; user 13/12/2026, thay quyết định M-15 "không có Phân tích"):
 * trang riêng mở từ màn nhà được giao, không phải một tab. Cùng các mục như trang Phân tích của web cho kỹ thuật viên: Môi trường
 * (kèm thời tiết ngoài trời hiện tại, ANALYTICS-FR-013) · Thiết bị · Sản lượng; không có Kiểm chứng, Gợi ý hệ số, So sánh nhà
 * (quyền lấy từ canPerform). Phạm vi Nhà › Zone chỉ gồm các nhà được giao (backend chỉ trả các nhà đó) */
export function TechnicianAnalyticsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const returnBack = useReturnBack()
  const now = useNow(CLOCK_INTERVAL_MS)
  const today = getVietnamDate(now)
  const scope = useAnalyticsScope()
  const [isScopeSheetOpen, setScopeSheetOpen] = useState(false)
  const [isRefreshing, setRefreshing] = useState(false)
  const house = scope.house
  // Dòng nhỏ trên tên nhà: farm (được giao ở từ 2 farm) và Zone đang xem
  const caption = [scope.hasMultipleFarms ? scope.farm?.name : undefined, scope.focusZone?.name].filter(Boolean).join(' · ')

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
          <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={handleRefresh} />
        </View>
      )
    }
    if (!house) {
      return (
        <View style={styles.content}>
          <EmptyState message={t('Bạn chưa được giao nhà nào')} />
        </View>
      )
    }

    return (
      // Ô nhập trong các mục (ghi chú báo cáo): ô đang nhập tự cuộn lên trên bàn phím
      <KeyboardAwareScrollView
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // Hàng nhóm + chip mục con dính đầu màn khi cuộn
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
          {/* Không có So sánh nhà nên không có nhà nào để mở từ danh sách so sánh */}
          <AnalyticsSectionContent scope={scope} today={today} onOpenHouse={scope.selectHouse} />
        </View>
      </KeyboardAwareScrollView>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      {/* Tên nhà ▾ là nút phạm vi: dòng nhỏ phía trên là farm và Zone; chạm mở sheet chọn Nhà › Zone */}
      <AppHeader
        onBack={returnBack ?? goBack}
        leading={
          <HeaderPicker
            title={house?.name ?? t('Phân tích')}
            caption={house && caption ? caption : undefined}
            onPress={house ? () => setScopeSheetOpen(true) : undefined}
            accessibilityLabel={
              house ? t('{house}, {caption}, bấm để đổi trang trại, nhà, Zone', { house: house.name, caption }) : t('Phân tích')
            }
          />
        }
      />
      {renderBody()}
      <AnalyticsScopeSheet scope={scope} visible={isScopeSheetOpen} onClose={() => setScopeSheetOpen(false)} />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.lg, gap: Spacing.md },
  section: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
})
