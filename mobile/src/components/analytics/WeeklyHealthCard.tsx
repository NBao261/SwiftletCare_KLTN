import { StyleSheet, View } from 'react-native'
import { UserCircleIcon } from 'phosphor-react-native'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { StatStrip } from '@/components/analytics/StatStrip'
import { RetryLine } from '@/components/common/RetryLine'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useHealthReports } from '@/hooks/analytics/useHealthReports'
import { useHouseHealthReport } from '@/hooks/analytics/useHouseHealthReport'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDateTime } from '@/utils/date.utils'
import { formatReportPeriod } from '@/utils/healthReport.utils'
import { getAlertTypeLabelOrOther } from '@/utils/label.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

const SKELETON_HEIGHT = 260

interface WeeklyHealthCardProps {
  houseId: string
  zoneId: string
}

// Loại cảnh báo phát sinh nhiều nhất trong kỳ, null khi kỳ không có cảnh báo
function getTopAlertType(alertsByType: Partial<Record<string, number>>): string | null {
  let topType: string | null = null
  let topCount = 0
  for (const [type, count] of Object.entries(alertsByType)) {
    if ((count ?? 0) > topCount) {
      topType = type
      topCount = count ?? 0
    }
  }
  return topType
}

// Số một chữ số lẻ, chưa có thì "_"
function formatOneDecimal(value: number | null | undefined): string {
  return value === null || value === undefined ? '_' : formatDecimal(value, 1)
}

// Báo cáo tuần mới nhất của nhà, như thẻ "Báo cáo sức khoẻ tuần" của web: mục của Zone đang xem (trong ngưỡng, tự động,
// cảnh báo), khí NH3, CO2, tỷ lệ chim về và kết luận của chuyên gia — chỉ đọc. Chưa có báo cáo vẫn hiện đủ khung với "_"
export function WeeklyHealthCard({ houseId, zoneId }: WeeklyHealthCardProps) {
  const palette = usePalette()
  const listQuery = useHealthReports({ houseId }, { kind: 'WEEKLY' }, true)
  const latestId = listQuery.data?.pages[0]?.data[0]?._id ?? ''
  const reportQuery = useHouseHealthReport(latestId)
  const report = latestId ? reportQuery.data : undefined
  const isLoading = listQuery.isLoading || (Boolean(latestId) && reportQuery.isLoading)
  const isError = listQuery.isError || (Boolean(latestId) && reportQuery.isError)

  if (isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} />
  if (isError) {
    return (
      <Card style={styles.card}>
        <SectionHeader title={t('Báo cáo sức khoẻ tuần')} />
        <RetryLine
          message={t('Không tải được báo cáo')}
          onRetry={() => (latestId ? reportQuery.refetch() : listQuery.refetch())}
          isRetrying={listQuery.isFetching || reportQuery.isFetching}
        />
      </Card>
    )
  }

  const metrics = report?.zone_sections?.find(section => section.zone_id === zoneId)
  const averageReturnRate = report?.house_metrics?.avg_return_rate ?? null
  const conclusion = report?.expert_conclusion ?? null
  const alertTotal = Object.values(metrics?.alerts_by_type ?? {}).reduce<number>((total, count) => total + (count ?? 0), 0)
  const topAlertType = metrics ? getTopAlertType(metrics.alerts_by_type) : null
  const samplesSub = metrics ? t('Từ {count} lần đo', { count: formatDecimal(metrics.sample_count, 0) }) : '_'
  const unit = metrics ? '%' : undefined
  let alertsSub = '_'
  if (metrics) {
    alertsSub = topAlertType
      ? t('Nhiều nhất: {type}', { type: getAlertTypeLabelOrOther(topAlertType) })
      : t('Không có cảnh báo')
  }

  return (
    <Card style={styles.card}>
      <SectionHeader
        title={t('Báo cáo sức khoẻ tuần')}
        subtitle={
          report
            ? t('Kỳ {period}', { period: formatReportPeriod(report) })
            : t('Báo cáo tuần của nhà (thứ Hai đến Chủ nhật) do hệ thống tổng hợp, chuyên gia viết kết luận')
        }
      />
      <StatStrip
        items={[
          { label: t('Nhiệt độ trong ngưỡng'), value: formatOneDecimal(metrics?.temp_in_range_pct), unit, sub: samplesSub },
          { label: t('Độ ẩm trong ngưỡng'), value: formatOneDecimal(metrics?.humidity_in_range_pct), unit, sub: samplesSub },
          {
            label: t('Thời gian tự động'),
            value: formatOneDecimal(metrics?.auto_mode_pct),
            unit,
            sub: metrics
              ? t('Phun {misting} lần · quạt {ventilation} lần', {
                  misting: formatDecimal(metrics.misting_switches, 0),
                  ventilation: formatDecimal(metrics.ventilation_switches, 0),
                })
              : '_',
          },
          { label: t('Cảnh báo trong kỳ'), value: metrics ? formatDecimal(alertTotal, 0) : '_', sub: alertsSub },
        ]}
      />
      <View style={styles.lines}>
        <Text variant="small">
          {t('NH3 trung bình {average} · cao nhất {max} ppm', {
            average: formatOneDecimal(metrics?.nh3_avg),
            max: formatOneDecimal(metrics?.nh3_max),
          })}
        </Text>
        <Text variant="small">
          {t('CO2 trung bình {average} · cao nhất {max} ppm', {
            average: formatOneDecimal(metrics?.co2_avg),
            max: formatOneDecimal(metrics?.co2_max),
          })}
        </Text>
        {averageReturnRate !== null && (
          <Text variant="small">
            {t('Tỷ lệ chim về trung bình của nhà {value}%', { value: formatDecimal(averageReturnRate, 1) })}
          </Text>
        )}
      </View>
      {/* Kết luận của chuyên gia: khối viền mảnh nền Paper như web */}
      <View style={[styles.conclusion, { backgroundColor: palette.surfaceStrong, borderColor: palette.border }]}>
        <Text variant="small" weight="semiBold" color={palette.textSecondary}>
          {t('Kết luận của chuyên gia')}
        </Text>
        {conclusion ? (
          <>
            <Text variant="body">{conclusion.text}</Text>
            <View style={styles.byline}>
              <UserCircleIcon size={14} color={palette.textSecondary} />
              <Text variant="small" color={palette.textSecondary}>
                {t('{name} · {time}', { name: conclusion.by?.full_name ?? t('Chuyên gia'), time: formatDateTime(conclusion.at) })}
              </Text>
            </View>
          </>
        ) : (
          <Text variant="small" color={palette.textSecondary}>
            {report
              ? t('Chuyên gia chưa viết kết luận cho kỳ này.')
              : t('Chưa có báo cáo tuần nào. Báo cáo đầu tiên được tạo sau tuần đầu tiên của nhà.')}
          </Text>
        )}
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.lg },
  lines: { gap: Spacing.xs },
  conclusion: { gap: Spacing.sm, padding: Spacing.lg, borderRadius: Radius.md, borderWidth: BorderWidth.regular },
  byline: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
})
