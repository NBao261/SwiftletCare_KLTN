import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ReportsPageContent } from '@/components/analytics/ReportsPageContent'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { AppHeader } from '@/components/layout/AppHeader'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Radius, Spacing } from '@/constants/theme'
import { useAnalyticsScope } from '@/hooks/analytics/useAnalyticsScope'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'

const SKELETON_HEIGHT = 240

/** Báo cáo sức khỏe của một nhà — trang con riêng có nút ‹ (user, 01/12/2026), không còn là tab trong màn Phân tích. Mở từ nút "Báo
 * cáo" ở Phân tích, thẻ báo cáo mới (nhiều báo cáo) ở Trang chủ, trang Tài khoản; một báo cáo cụ thể (thông báo, việc chờ) mở thẳng trang
 * chi tiết report-detail. Nội dung: ReportsPageContent (Tạo báo cáo, nhật ký đã xuất, Chưa kết luận) */
export default function ReportsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const queryClient = useQueryClient()
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.back())
  const scope = useAnalyticsScope()

  const renderBody = () => {
    if (scope.isLoading) {
      return (
        <View style={styles.padded}>
          <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
        </View>
      )
    }
    if (scope.isError) {
      return (
        <View style={styles.padded}>
          <EmptyState
            message={t('Không tải được')}
            actionLabel={t('Thử lại')}
            onAction={() => refetchVisibleQueries(queryClient)}
          />
        </View>
      )
    }
    if (!scope.house) {
      return (
        <View style={styles.padded}>
          <EmptyState message={t('Farm chưa có nhà yến')} />
        </View>
      )
    }
    return <ReportsPageContent scope={scope} />
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={
          <HeaderPicker
            title={t('Báo cáo sức khỏe')}
            subtitle={scope.house?.name}
            accessibilityLabel={scope.house ? `${t('Báo cáo sức khỏe')}, ${scope.house.name}` : t('Báo cáo sức khỏe')}
          />
        }
      />
      <View style={styles.body}>{renderBody()}</View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1 },
  padded: { padding: Spacing.lg },
})
