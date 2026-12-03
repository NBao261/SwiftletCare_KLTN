import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { HouseIcon } from 'phosphor-react-native'
import { HouseReportDetail } from '@/components/analytics/HouseReportDetail'
import { HeaderPicker } from '@/components/farm/HeaderPicker'
import { AppHeader } from '@/components/layout/AppHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { FormMessage } from '@/components/ui/form-message'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useHouseHealthReport } from '@/hooks/analytics/useHouseHealthReport'
import { useReportExportHistory } from '@/hooks/analytics/useReportExportHistory'
import { useShareHealthReport } from '@/hooks/analytics/useShareHealthReport'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useReturnBack } from '@/hooks/navigation/useReturnBack'
import { usePalette } from '@/hooks/theme/usePalette'
import { useAuthStore } from '@/stores/authStore'
import { canEditConclusion, formatReportPeriod, getReportKindLabel } from '@/utils/healthReport.utils'
import { formatDateTime } from '@/utils/date.utils'
import { getReportKindTitle } from '@/utils/healthReportFacts.utils'
import { formatPdfReportPeriod } from '@/utils/healthReportHtml.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_HEIGHT = 320

interface HealthReportDetailPageProps {
  reportId: string
}

// Trang chi tiết một báo cáo sức khỏe (user, 02/12/2026): mở từ dòng "Chưa kết luận" của trang Báo cáo, thông báo, thẻ báo cáo mới, việc
// chờ chuyên gia. Cùng bố cục trang báo cáo của web: đầu báo cáo (tên nhà; loại · kỳ · lúc tạo), rồi HouseReportDetail (trạng thái các
// ngày, đàn chim, thời tiết, kết luận — chuyên gia viết ngay tại đó, EXPERT-FR-006 —, các ngày, theo Zone); thanh đáy cố định
// [Chia sẻ CSV] · [Xem trước PDF] cho role được xuất
export function HealthReportDetailPage({ reportId }: HealthReportDetailPageProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const returnBack = useReturnBack()
  const goBack = returnBack ?? (() => router.back())
  const user = useAuthStore(state => state.user)
  const reportQuery = useHouseHealthReport(reportId)
  const report = reportQuery.data
  const hasExpert = useFarmHasExpert(report?.farm_id ?? '') ?? false
  const shareReport = useShareHealthReport()
  const exportHistory = useReportExportHistory()
  const canShare = canPerform(user, 'exportHealthReport')
  const canWrite = canPerform(user, 'writeConclusion')
  // Chủ trại trên farm có chuyên gia nhắc chuyên gia viết kết luận còn thiếu (BR-22 nhóm C)
  const canRemindExpert = canPerform(user, 'remindExpert', { farmHasExpert: hasExpert })
  const periodText = report ? `${getReportKindLabel(report.kind)} · ${formatReportPeriod(report)}` : undefined

  const shareCsv = () => {
    if (!report) return
    shareReport.mutate(
      { report, format: 'csv' },
      {
        onSuccess: () =>
          exportHistory.add({
            reportId: report._id,
            houseId: report.house_id,
            houseName: report.house_name,
            periodText: periodText ?? '',
            format: 'csv',
            at: new Date().toISOString(),
          }),
      },
    )
  }

  const renderBody = () => {
    if (reportQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
    if (reportQuery.isError || !report) {
      return (
        <EmptyState message={t('Không tải được báo cáo')} actionLabel={t('Thử lại')} onAction={() => reportQuery.refetch()} />
      )
    }
    return (
      <>
        {/* Đầu báo cáo như web: tên nhà là tiêu đề (icon nhà), dòng dưới "Báo cáo tuần · kỳ · Tạo lúc …" */}
        <Card style={styles.identity}>
          <View style={styles.houseRow}>
            <HouseIcon size={24} color={palette.text} weight="bold" />
            <Text variant="heading" numberOfLines={1} style={styles.flex}>
              {report.house_name}
            </Text>
          </View>
          <Text variant="body" weight="semiBold" color={palette.textSecondary}>
            {`${getReportKindTitle(report.kind)} · ${formatPdfReportPeriod(report)} · ${t('Tạo lúc {time}', { time: formatDateTime(report.generated_at) })}`}
          </Text>
        </Card>
        <HouseReportDetail
          // Đổi báo cáo thì ô kết luận bắt đầu lại từ bản đã lưu
          key={report._id}
          report={report}
          hasExpert={hasExpert}
          canEditConclusion={canWrite && canEditConclusion(report.expert_conclusion, user?._id ?? null)}
          canRemindExpert={canRemindExpert}
        />
      </>
    )
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        onBack={goBack}
        leading={
          <HeaderPicker
            title={t('Chi tiết báo cáo')}
            subtitle={periodText}
            accessibilityLabel={periodText ? `${t('Chi tiết báo cáo')}, ${periodText}` : t('Chi tiết báo cáo')}
          />
        }
      />
      {/* Ô kết luận đang nhập tự cuộn lên trên bàn phím */}
      <KeyboardAwareScrollView
        bottomOffset={Spacing.xl}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: (canShare ? Spacing.lg : insets.bottom) + Spacing.lg }]}
      >
        {renderBody()}
      </KeyboardAwareScrollView>
      {canShare && report && (
        <View
          style={[
            styles.actions,
            { paddingBottom: insets.bottom + Spacing.md, backgroundColor: palette.background, borderTopColor: palette.divider },
          ]}
        >
          <FormMessage message={shareReport.isError ? t('Chưa chia sẻ được báo cáo, thử lại') : null} />
          <View style={styles.buttons}>
            <Button
              label={t('Chia sẻ CSV')}
              variant="secondary"
              onPress={shareCsv}
              loading={shareReport.isPending}
              disabled={shareReport.isPending}
              style={styles.flex}
            />
            <Button
              label={t('Xem trước PDF')}
              onPress={() => router.push({ pathname: '/report-preview/[reportId]', params: { reportId: report._id } })}
              style={styles.flex}
            />
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.lg },
  identity: { gap: Spacing.xs },
  houseRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  actions: { gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
  buttons: { flexDirection: 'row', gap: Spacing.sm },
})
