import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/ui/form-message'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useReportExportHistory } from '@/hooks/analytics/useReportExportHistory'
import { useShareHealthReport } from '@/hooks/analytics/useShareHealthReport'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HouseHealthReport } from '@/types'
import { formatReportPeriod, getReportKindLabel } from '@/utils/healthReport.utils'
import { t } from '@/utils/i18n.utils'

interface HealthReportExportBarProps {
  report: HouseHealthReport
}

// Thanh đáy cố định [Chia sẻ CSV] · [Xem trước PDF] của chi tiết báo cáo cho chủ trại và kỹ thuật viên (Report 3 §2.4: tải báo cáo PDF
// và chỉ số ngày CSV — kỹ thuật viên ở nhà được giao; EXPERT-FR-013). Xem trước PDF mở report-preview, nơi có nút Xuất báo cáo
export function HealthReportExportBar({ report }: HealthReportExportBarProps) {
  const palette = usePalette()
  const insets = useSafeAreaInsets()
  const shareReport = useShareHealthReport()
  const exportHistory = useReportExportHistory()

  const shareCsv = () => {
    shareReport.mutate(
      { report, format: 'csv' },
      {
        // Ghi vào nhật ký xuất của máy, như lần xuất PDF ở màn xem trước
        onSuccess: () =>
          exportHistory.add({
            reportId: report._id,
            houseId: report.house_id,
            houseName: report.house_name,
            periodText: `${getReportKindLabel(report.kind)} · ${formatReportPeriod(report)}`,
            format: 'csv',
            at: new Date().toISOString(),
          }),
      },
    )
  }

  return (
    <View
      style={[
        styles.bar,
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
  )
}

const styles = StyleSheet.create({
  bar: { gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, borderTopWidth: BorderWidth.hairline },
  buttons: { flexDirection: 'row', gap: Spacing.sm },
  flex: { flex: 1 },
})
