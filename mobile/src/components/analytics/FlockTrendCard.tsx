import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { SectionHeader } from '@/components/analytics/SectionHeader'
import { StatStrip } from '@/components/analytics/StatStrip'
import { CHART_HEIGHT, ChartFrame } from '@/components/charts/ChartFrame'
import { FlockBarChart } from '@/components/charts/FlockBarChart'
import { Card } from '@/components/ui/card'
import { Spacing } from '@/constants/theme'
import { useFlockTrend } from '@/hooks/analytics/useFlockTrend'
import { usePalette } from '@/hooks/theme/usePalette'
import type { FlockPeriod } from '@/types'
import { formatFlockPeriod } from '@/utils/analytics.utils'
import { APPROXIMATE_SIGN } from '@/utils/camera.utils'
import { formatDecimal } from '@/utils/number.utils'
import { t } from '@/utils/i18n.utils'

type FlockGranularity = 'weekly' | 'monthly'

const PERCENT_DIGITS = 1

// Dòng nhỏ dưới số kỳ gần nhất: kỳ nào, bao nhiêu ngày đủ hai phiên đếm
function getLatestNote(latest: FlockPeriod | undefined, granularity: FlockGranularity): string | undefined {
  if (!latest) return undefined
  const period = formatFlockPeriod(latest.period)
  return granularity === 'weekly'
    ? t('Tuần từ {date} · {n} ngày đủ phiên', { date: period, n: latest.days })
    : t('Tháng {month} · {n} ngày đủ phiên', { month: period, n: latest.days })
}

// Quy mô đàn theo thời gian (ANALYTICS-FR-002), như thẻ cùng tên của web: số chim ra buổi sáng trung bình mỗi tuần hoặc mỗi tháng
// trong 90 ngày, kèm % đổi của kỳ gần nhất so với kỳ trước; chỉ tính ngày đủ hai phiên đếm, không theo khoảng thời gian đang chọn
export function FlockTrendCard({ houseId, houseName }: { houseId: string; houseName: string }) {
  const palette = usePalette()
  const [granularity, setGranularity] = useState<FlockGranularity>('weekly')
  const trendQuery = useFlockTrend(houseId)
  const periods = trendQuery.data?.flock_trend?.[granularity] ?? []
  const latest = periods[periods.length - 1]
  const change = latest?.change_pct ?? null
  const latestText = latest ? `${APPROXIMATE_SIGN}${formatDecimal(latest.mean_morning_exit)}` : '_'
  const changeText = change === null ? '_' : `${change > 0 ? '+' : ''}${formatDecimal(change, PERCENT_DIGITS)}`

  return (
    <Card style={styles.card}>
      <SectionHeader
        title={t('Quy mô đàn theo thời gian')}
        subtitle={t('{house} · trung bình, 90 ngày qua', { house: houseName })}
      />
      <ChoiceChips
        options={[
          { id: 'weekly', label: t('Theo tuần') },
          { id: 'monthly', label: t('Theo tháng') },
        ]}
        selectedId={granularity}
        onSelect={setGranularity}
        placement="card"
        accessibilityLabel={t('Gộp theo')}
      />
      {latest && (
        <StatStrip
          items={[
            { label: t('Kỳ gần nhất'), value: latestText, sub: getLatestNote(latest, granularity) },
            {
              label: t('So với kỳ trước'),
              value: changeText,
              unit: change === null ? undefined : '%',
              sub: t('Phần trăm thay đổi'),
            },
          ]}
        />
      )}
      <ChartFrame
        summary={t('Quy mô đàn {count} kỳ, kỳ gần nhất {value} chim', { count: periods.length, value: latestText })}
        isLoading={trendQuery.isLoading}
        isError={trendQuery.isError}
        isEmpty={periods.length === 0}
        onRetry={() => trendQuery.refetch()}
        emptyMessage={t('Chưa có ngày nào đủ 2 phiên đếm trong 90 ngày gần nhất.')}
        legend={[{ label: t('Số chim ra buổi sáng trung bình'), color: palette.houseHealthy }]}
      >
        {width => (
          <FlockBarChart
            width={width}
            height={CHART_HEIGHT}
            periods={periods.map(item => item.period)}
            values={periods.map(item => Math.round(item.mean_morning_exit))}
            formatPeriod={formatFlockPeriod}
          />
        )}
      </ChartFrame>
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.md },
})
