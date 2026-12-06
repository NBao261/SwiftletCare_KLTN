import { useState } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HealthReportDetailPage } from '@/components/analytics/HealthReportDetailPage'
import { HealthReportExportBar } from '@/components/analytics/HealthReportExportBar'
import { HouseReportDetail } from '@/components/analytics/HouseReportDetail'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { useHouseHealthReport } from '@/hooks/analytics/useHouseHealthReport'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canEditConclusion } from '@/utils/healthReport.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_HEIGHT = 420

/** Chi tiết một báo cáo sức khoẻ theo nhà (EXPERT-FR-005/006), màn riêng như trang chi tiết báo cáo của web: mở từ danh sách Báo cáo,
 * thông báo báo cáo mới, khối "Báo cáo mới" ở Trang chủ và việc chờ chuyên gia. Chuyên gia viết hoặc sửa kết luận ngay trên màn;
 * chủ trại trên farm có chuyên gia nhắc chuyên gia một lần (BR-22). Chủ trại và kỹ thuật viên chia sẻ CSV, xem trước rồi xuất PDF ở thanh đáy
 * (Report 3 §2.4) */
function HealthReportOperationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const { reportId = '' } = useLocalSearchParams<{ reportId?: string }>()
  const reportQuery = useHouseHealthReport(reportId || null)
  const report = reportQuery.data
  const hasExpert = useFarmHasExpert(report?.farm_id ?? '') ?? false
  const canShare = canPerform(user, 'exportHealthReport')
  const showsExportBar = canShare && Boolean(report)
  const [isRefreshing, setRefreshing] = useState(false)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await reportQuery.refetch()
    } finally {
      setRefreshing(false)
    }
  }

  const renderBody = () => {
    if (reportQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
    if (reportQuery.isError || !report) {
      return <EmptyState message={t('Không tải được báo cáo')} actionLabel={t('Thử lại')} onAction={() => reportQuery.refetch()} />
    }
    return (
      <HouseReportDetail
        // Đổi báo cáo thì ô kết luận bắt đầu lại từ bản đã lưu
        key={report._id}
        report={report}
        hasExpert={hasExpert}
        canEditConclusion={canPerform(user, 'writeConclusion') && canEditConclusion(report.expert_conclusion, user?._id ?? null)}
        canRemindExpert={canPerform(user, 'remindExpert', { farmHasExpert: hasExpert })}
      />
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Chi tiết báo cáo')} onBack={goBack} />
      {/* Ô viết kết luận của chuyên gia: ô đang nhập tự cuộn lên trên bàn phím */}
      <KeyboardAwareScrollView
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: (showsExportBar ? 0 : insets.bottom) + Spacing.lg }]}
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
      </KeyboardAwareScrollView>
      {showsExportBar && report && <HealthReportExportBar report={report} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
})

/** Chuyên gia mở trang báo cáo riêng của mình (HealthReportDetailPage, như report-detail/); chủ trại và kỹ thuật viên mở màn trên */
export default function HealthReportScreen() {
  const language = useLanguage()
  const user = useAuthStore(state => state.user)
  const { reportId = '' } = useLocalSearchParams<{ reportId?: string }>()
  if (canPerform(user, 'viewExpertQueue')) return <HealthReportDetailPage key={language} reportId={reportId} />
  return <HealthReportOperationsScreen />
}
