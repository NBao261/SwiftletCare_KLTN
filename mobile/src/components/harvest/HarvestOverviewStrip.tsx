import { StatStrip, type StatItem } from '@/components/analytics/StatStrip'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { RetryLine } from '@/components/common/RetryLine'
import { Radius } from '@/constants/theme'
import { useFarmHarvests } from '@/hooks/harvest/useFarmHarvests'
import { formatDate, getVietnamDate } from '@/utils/date.utils'
import { summarizeHarvestOverview, type HarvestPeriodSummary } from '@/utils/harvest.utils'
import { t } from '@/utils/i18n.utils'
import { formatDecimal } from '@/utils/number.utils'

// Như web: số kg hiện 2 chữ số lẻ, % thay đổi 1 chữ số lẻ
const KILOGRAM_DIGITS = 2
const PERCENT_DIGITS = 1
const SKELETON_HEIGHT = 120

interface HarvestOverviewStripProps {
  farmId: string
  // Các Zone của nhà đang xem: sản lượng tính cho cả nhà
  zoneIds: string[]
}

// "+12,5" cho số dương để đọc rõ chiều tăng
function formatChange(value: number): string {
  return `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatDecimal(value, PERCENT_DIGITS)}`
}

// Dải 3 số đầu trang Thu hoạch như web (HarvestStatsCards): đợt gần nhất, quý hiện tại, cả năm — chỉ tính lần thu đã xác nhận, kèm %
// so với đợt trước, quý trước, năm ngoái
export function HarvestOverviewStrip({ farmId, zoneIds }: HarvestOverviewStripProps) {
  const harvestsQuery = useFarmHarvests(farmId)

  if (harvestsQuery.isLoading) return <Skeleton width="100%" height={SKELETON_HEIGHT} radius={Radius.lg} />
  if (harvestsQuery.isError) {
    return (
      <Card>
        <RetryLine
          message={t('Không tải được sản lượng')}
          onRetry={() => harvestsQuery.refetch()}
          isRetrying={harvestsQuery.isFetching}
        />
      </Card>
    )
  }

  const overview = summarizeHarvestOverview(harvestsQuery.data?.data ?? [], zoneIds, getVietnamDate())
  const { latest, quarter, year } = overview
  const periodSub = (summary: HarvestPeriodSummary, changeKey: string): string => {
    const base = t('{nests} tổ · {runs} đợt thu', { nests: formatDecimal(summary.nests), runs: summary.runs })
    return summary.changePercent === null ? base : `${base}\n${t(changeKey, { change: formatChange(summary.changePercent) })}`
  }

  const items: StatItem[] = [
    {
      label: t('Đợt thu gần nhất'),
      value: latest ? formatDecimal(latest.kilograms, KILOGRAM_DIGITS) : '_',
      unit: latest ? 'kg' : undefined,
      sub: latest
        ? [
            formatDate(latest.run.harvest_date),
            latest.changePercent === null
              ? null
              : t('{change}% so với đợt trước', { change: formatChange(latest.changePercent) }),
          ]
            .filter(Boolean)
            .join('\n')
        : t('Chưa có đợt nào'),
    },
    {
      label: t('Quý {quarter}/{year}', { quarter: quarter.quarter, year: quarter.year }),
      value: quarter.runs > 0 ? formatDecimal(quarter.kilograms, KILOGRAM_DIGITS) : '_',
      unit: quarter.runs > 0 ? 'kg' : undefined,
      sub: periodSub(quarter, '{change}% so với quý trước'),
    },
    {
      label: t('Năm {year}', { year: year.year }),
      value: year.runs > 0 ? formatDecimal(year.kilograms, KILOGRAM_DIGITS) : '_',
      unit: year.runs > 0 ? 'kg' : undefined,
      sub: periodSub(year, '{change}% so với năm ngoái'),
    },
  ]

  return (
    <Card>
      <StatStrip items={items} />
    </Card>
  )
}
