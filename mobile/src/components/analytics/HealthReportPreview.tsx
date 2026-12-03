import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useHouseHealthReport } from '@/hooks/analytics/useHouseHealthReport'
import { usePdfFonts } from '@/hooks/analytics/usePdfFonts'
import { useReportExportHistory } from '@/hooks/analytics/useReportExportHistory'
import { useShareHealthReport } from '@/hooks/analytics/useShareHealthReport'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useAuthStore } from '@/stores/authStore'
import { formatReportPeriod, getReportKindLabel } from '@/utils/healthReport.utils'
import { buildHealthReportHtml } from '@/utils/healthReportHtml.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const PAGE_SKELETON_HEIGHT = 480

interface HealthReportPreviewProps {
  reportId: string
}

// Trang xem trước báo cáo trước khi xuất (user, 01/12/2026): hiện đúng file PDF sẽ xuất — cùng HTML với bản in (buildHealthReportHtml),
// đặt trong một tờ A4 trắng, phóng to được — rồi ở đáy [Huỷ] quay lại, [Xuất báo cáo] in PDF và mở bảng chia sẻ của máy
export function HealthReportPreview({ reportId }: HealthReportPreviewProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.back())
  const toast = useToastMessage()
  const reportQuery = useHouseHealthReport(reportId)
  const fontsQuery = usePdfFonts()
  const shareReport = useShareHealthReport()
  const exportHistory = useReportExportHistory()
  const canExport = canPerform(
    useAuthStore(state => state.user),
    'exportHealthReport',
  )
  const report = reportQuery.data
  // Chờ font xong mới dựng để bản xem trước dùng đúng font của file PDF
  const html = useMemo(
    () => (report && !fontsQuery.isLoading ? buildHealthReportHtml(report, fontsQuery.data ?? null, true) : null),
    [report, fontsQuery.isLoading, fontsQuery.data],
  )

  const handleExport = () => {
    if (!report) return
    shareReport.mutate(
      { report, format: 'pdf' },
      {
        onSuccess: () => {
          exportHistory.add({
            reportId: report._id,
            houseId: report.house_id,
            houseName: report.house_name,
            periodText: `${getReportKindLabel(report.kind)} · ${formatReportPeriod(report)}`,
            format: 'pdf',
            at: new Date().toISOString(),
          })
          toast.show(t('Đã xuất báo cáo'))
        },
      },
    )
  }

  const renderBody = () => {
    if (reportQuery.isLoading || (report && !html)) {
      return (
        <View style={styles.padded}>
          <Skeleton width="100%" height={PAGE_SKELETON_HEIGHT} radius={Radius.lg} />
        </View>
      )
    }
    if (reportQuery.isError || !report || !html) {
      return (
        <EmptyState message={t('Không tải được báo cáo')} actionLabel={t('Thử lại')} onAction={() => reportQuery.refetch()} />
      )
    }
    return (
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        style={[styles.flex, { backgroundColor: palette.background }]}
        // Bản xem trước chỉ để đọc: không mở liên kết, không chạy script
        javaScriptEnabled={false}
        setBuiltInZoomControls
        setDisplayZoomControls={false}
        accessibilityLabel={t('Bản xem trước báo cáo {period}', { period: formatReportPeriod(report) })}
      />
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Xem trước báo cáo')} onBack={goBack} />
      <View style={styles.flex}>{renderBody()}</View>
      {/* Thanh đáy cố định: Huỷ quay lại, Xuất báo cáo in PDF rồi mở bảng chia sẻ */}
      <View
        style={[
          styles.actions,
          { paddingBottom: insets.bottom + Spacing.md, backgroundColor: palette.background, borderTopColor: palette.divider },
        ]}
      >
        <FormMessage message={shareReport.isError ? t('Chưa chia sẻ được báo cáo, thử lại') : null} />
        <View style={styles.buttons}>
          <Button label={t('Huỷ')} variant="secondary" onPress={goBack} style={styles.flex} />
          {canExport && (
            <Button
              label={t('Xuất báo cáo')}
              onPress={handleExport}
              loading={shareReport.isPending}
              disabled={!report || !html || shareReport.isPending}
              style={styles.flex}
            />
          )}
        </View>
      </View>
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.xxl * 2} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  padded: { padding: Spacing.lg },
  actions: { gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
  buttons: { flexDirection: 'row', gap: Spacing.sm },
})
