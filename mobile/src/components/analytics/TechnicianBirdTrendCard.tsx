import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { TechnicianBucketSheet } from '@/components/analytics/TechnicianBucketSheet'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { BirdBarChart } from '@/components/charts/BirdBarChart'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { useBirdDaily } from '@/hooks/analytics/useBirdDaily'
import { usePalette } from '@/hooks/theme/usePalette'
import { averageReturnRate, groupBirdDays } from '@/utils/analytics.utils'
import { formatPercentValue } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

// Kỹ thuật viên xem tuần vừa qua của nhà mình (ANALYTICS-FR-002); xem dài hơn là việc của chủ trại, chuyên gia ở Phân tích
const TREND_DAYS = 7

interface TechnicianBirdTrendCardProps {
  houseId: string
  // Ngày hôm nay giờ Việt Nam (YYYY-MM-DD)
  today: string
}

// Nhãn trục của một ngày: "26/10"
function formatDayLabel(startDate: string): string {
  const [, month, day] = startDate.split('-')
  return `${day}/${month}`
}

/** "Đàn chim 7 ngày" ở tab Lịch sử của màn nhà kỹ thuật viên: chim ra / về mỗi ngày và tỉ lệ về tổ của cả nhà, chạm một ngày mở số
 * đếm 5 phút (sau khi vẽ lại vòng đếm, thợ xem buổi đếm đã ổn chưa — MF-03). Màn riêng của kỹ thuật viên, dùng chung biểu đồ của
 * mục Đàn chim (BirdTab) */
export function TechnicianBirdTrendCard({ houseId, today }: TechnicianBirdTrendCardProps) {
  const palette = usePalette()
  const dailyQuery = useBirdDaily(houseId, TREND_DAYS, today)
  const [bucketDate, setBucketDate] = useState<string | null>(null)
  const currentDays = dailyQuery.data?.current ?? []
  const rows = groupBirdDays(currentDays, 'day')
  const average = averageReturnRate(currentDays)
  const hasIncomplete = rows.some(row => row.isIncomplete)
  const dates = currentDays.map(day => day.date).sort()

  return (
    <Card style={styles.card}>
      <SectionHeader title={t('Đàn chim 7 ngày')} subtitle={t('Số chim ra, về mỗi ngày và tỉ lệ về tổ của cả nhà')} />
      <ChartFrame
        summary={t('Đàn chim {count} kỳ, tỉ lệ về tổ trung bình {rate}', {
          count: rows.length,
          rate: average === null ? '_' : formatPercentValue(average),
        })}
        isLoading={dailyQuery.isLoading}
        isError={dailyQuery.isError}
        isEmpty={rows.length === 0}
        isFetching={dailyQuery.isFetching && !dailyQuery.isLoading}
        onRetry={() => dailyQuery.refetch()}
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
            formatLabel={row => formatDayLabel(row.startDate)}
            onPressRow={row => setBucketDate(row.startDate)}
          />
        )}
      </ChartFrame>
      {rows.length > 0 && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Chạm một ngày để xem số đếm 5 phút.')}
        </Text>
      )}
      {hasIncomplete && (
        <Text variant="small" color={palette.textSecondary}>
          {t('Cột xám: ngày thiếu phiên sáng hoặc chiều, chưa tính tỉ lệ về tổ.')}
        </Text>
      )}
      <TechnicianBucketSheet
        houseId={houseId}
        date={bucketDate}
        dates={dates}
        onChangeDate={setBucketDate}
        onClose={() => setBucketDate(null)}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
})
