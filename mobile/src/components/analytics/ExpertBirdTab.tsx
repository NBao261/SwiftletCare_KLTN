import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { getISOWeek, parseISO } from 'date-fns'
import { Card } from '@/components/ui/card'
import { BucketSheet } from '@/components/analytics/BucketSheet'
import { ExpertCorrelationCard } from '@/components/analytics/ExpertCorrelationCard'
import { BirdBarChart } from '@/components/charts/BirdBarChart'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import type { ExpertAnalyticsScope } from '@/hooks/analytics/useExpertAnalyticsScope'
import { useBirdDaily } from '@/hooks/analytics/useBirdDaily'
import { usePalette } from '@/hooks/theme/usePalette'
import { averageReturnRate, groupBirdDays, type BirdPeriod, type BirdPeriodRow } from '@/utils/analytics.utils'
import { getBirdSpan, getBirdSpanDays } from '@/utils/birdSpan.utils'
import { formatPercentValue } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'
import { hasChartData } from '@/utils/chart.utils'

interface BirdTabProps {
  scope: ExpertAnalyticsScope
  // Ngày hôm nay giờ Việt Nam (YYYY-MM-DD)
  today: string
}

// Nhãn trục của một kỳ: ngày "26/10", tuần "T44", tháng "10/2026"
function formatPeriodLabel(row: BirdPeriodRow, period: BirdPeriod): string {
  const [year, month, day] = row.startDate.split('-')
  if (period === 'day') return `${day}/${month}`
  if (period === 'month') return `${month}/${year}`
  return t('T{week}', { week: getISOWeek(parseISO(row.startDate)) })
}

// Tab Đàn chim (theo nhà, đặc tả §4): ra/về theo ngày, tuần, tháng kèm tỉ lệ về tổ — chọn ở hàng khoảng phía trên (7 ngày, 30 ngày
// gộp ngày; 12 tuần; 12 tháng), trong thẻ không còn hàng chọn thứ hai; chạm một ngày mở số đếm 5 phút; tương quan môi trường – tỉ lệ về
// tổ theo từng tầng
export function ExpertBirdTab({ scope, today }: BirdTabProps) {
  const palette = usePalette()
  const houseId = scope.house?._id ?? ''
  const span = getBirdSpan(scope.range, scope.birdPeriod)
  const dailyQuery = useBirdDaily(houseId, getBirdSpanDays(span), today)
  // Tương quan môi trường giữ khoảng ngày (7 hoặc 30), không tải số đo cả năm
  const correlationDays = span === '30d' ? 30 : 7
  const [bucketDate, setBucketDate] = useState<string | null>(null)
  const currentDays = dailyQuery.data?.current ?? []
  const rows = groupBirdDays(currentDays, scope.birdPeriod)
  const average = averageReturnRate(currentDays)
  const hasIncomplete = rows.some(row => row.isIncomplete)
  const dates = currentDays.map(day => day.date).sort()

  return (
    <View style={styles.tab}>
      <Card>
        <ChartFrame
          title={t('Ra / Về')}
          summary={t('Đàn chim {count} kỳ, tỉ lệ về tổ trung bình {rate}', {
            count: rows.length,
            rate: average === null ? '_' : formatPercentValue(average),
          })}
          isLoading={dailyQuery.isLoading}
          isError={dailyQuery.isError}
          // Kỳ có mà không có số chim nào thì cũng là chưa có số liệu, không vẽ cột 0
          isEmpty={
            !hasChartData(
              rows.flatMap(row => [row.exit, row.entry]),
              false,
            )
          }
          isFetching={dailyQuery.isFetching && !dailyQuery.isLoading}
          onRetry={() => dailyQuery.refetch()}
          emptyAction={
            span === '7d'
              ? {
                  label: t('Xem 30 ngày'),
                  onPress: () => scope.selectRange('30d'),
                }
              : undefined
          }
          legend={[
            { label: t('Ra'), color: palette.houseHealthy },
            { label: t('Về'), color: palette.text },
            { label: t('Thiếu phiên'), color: palette.textSecondary },
          ]}
        >
          {width => (
            <BirdBarChart
              width={width}
              height={CHART_HEIGHT}
              rows={rows}
              formatLabel={row => formatPeriodLabel(row, scope.birdPeriod)}
              onPressRow={scope.birdPeriod === 'day' ? row => setBucketDate(row.startDate) : undefined}
            />
          )}
        </ChartFrame>
        {scope.birdPeriod === 'day' && rows.length > 0 && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Chạm một ngày để xem số đếm 5 phút.')}
          </Text>
        )}
        {hasIncomplete && (
          <Text variant="small" color={palette.textSecondary}>
            {t('Cột xám: ngày thiếu phiên sáng hoặc chiều, chưa tính tỉ lệ về tổ.')}
          </Text>
        )}
      </Card>

      {scope.zones.length > 0 && <ExpertCorrelationCard zones={scope.zones} days={correlationDays} />}

      <BucketSheet
        houseId={houseId}
        date={bucketDate}
        dates={dates}
        onChangeDate={setBucketDate}
        onClose={() => setBucketDate(null)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  tab: { gap: Spacing.md },
})
