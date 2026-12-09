import { useMemo } from 'react';
import { Bar } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import { format, parseISO } from 'date-fns';
import { Button, ChartEmptyFrame, EmptyState, LoadingSkeleton } from '@/components/ui';
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame';
import { BAR_MARK, CHART_FONT, CHART_LEGEND, SERIES_COLORS, X_AXIS_TICKS } from '@/components/features/farm-owner/analytics/analytics.constants';
import { groupBucketsByHour } from '@/components/features/farm-owner/analytics/analyticsMetrics';
import { analyticsDict } from '@/constants/analytics.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useHousesBirdCountBuckets } from '@/hooks/farm-owner/useAnalytics';
import { baseChartOptions } from '@/lib/chartTheme';

interface BirdHourlyCardProps {
  // 1 nhà, hoặc mọi nhà của farm khi lọc tất cả nhà yến (số đếm cộng lại)
  houseIds: string[];
  scopeLabel: string;
}

// Chim ra, vào theo giờ trong 24 giờ qua; số đếm cả ngày nằm ở thẻ "Số đếm hôm nay"
export default function BirdHourlyCard({ houseIds, scopeLabel }: BirdHourlyCardProps): JSX.Element {
  const { t } = useTranslation(analyticsDict);
  const buckets = useHousesBirdCountBuckets(houseIds);

  const hourlyCounts = useMemo(() => groupBucketsByHour(buckets.buckets), [buckets.buckets]);

  const chartData = useMemo(() => ({
    labels: hourlyCounts.map(hour => format(parseISO(hour.hourStart), 'HH:mm')),
    datasets: [
      { label: t('chart.exit'), data: hourlyCounts.map(hour => hour.exitCount), backgroundColor: SERIES_COLORS.exit, ...BAR_MARK },
      { label: t('chart.entry'), data: hourlyCounts.map(hour => hour.entryCount), backgroundColor: SERIES_COLORS.entry, ...BAR_MARK },
    ],
  }), [hourlyCounts, t]);

  const chartOptions = useMemo(() => ({
    ...baseChartOptions,
    plugins: { ...baseChartOptions.plugins, legend: { ...CHART_LEGEND, labels: { ...CHART_LEGEND.labels, font: CHART_FONT } } },
    scales: {
      x: { ...baseChartOptions.scales.x, ticks: { ...baseChartOptions.scales.x.ticks, ...X_AXIS_TICKS } },
      // Số chim là số nguyên, không âm: trục bắt đầu ở 0
      y: { ...baseChartOptions.scales.y, min: 0, ticks: { ...baseChartOptions.scales.y.ticks, precision: 0 } },
    },
  } as ChartOptions<'bar'>), []);

  // Biểu đồ theo trạng thái tải, lỗi, chưa có số đếm
  let chart = <LoadingSkeleton className="h-64 w-full" />;
  if (!buckets.isLoading && hourlyCounts.length === 0) chart = <ChartEmptyFrame message={t('hourly.empty')} className="h-64" />;
  if (!buckets.isLoading && hourlyCounts.length > 0) {
    chart = (
      <div className="h-64">
        <Bar data={chartData} options={chartOptions} />
      </div>
    );
  }
  if (!buckets.isLoading && buckets.isError) {
    chart = (
      <EmptyState
        title={t('common.loadError')}
        action={(
          <Button variant="secondary" size="sm" onClick={() => { void buckets.refetch(); }}>
            {t('common.retry')}
          </Button>
        )}
      />
    );
  }

  return (
    <FarmFrame title={t('hourly.title')} description={t('hourly.subtitle', { house: scopeLabel })}>
      {chart}
    </FarmFrame>
  );
}
