import { useCallback, useMemo, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import type { ChartOptions, TooltipItem } from 'chart.js';

import { Badge, ChartEmptyFrame, FilterChip, InfoTip, LoadingSkeleton } from '@/components/ui';
import StatStrip, { type StatItem } from '@/components/common/StatStrip';
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame';
import SegmentedChips from '@/components/features/farm-owner/analytics/SegmentedChips';
import {
  BAR_MARK,
  CHART_LEGEND,
  CORRELATION_DAY_OPTIONS,
  SERIES_COLORS,
  X_AXIS_TICKS,
  axisTitle,
  type CorrelationDayOption,
} from '@/components/features/farm-owner/analytics/analytics.constants';
import { correlationStrength, pearsonCorrelation, splitDaysByMetric, type MetricDayGroup } from '@/components/features/farm-owner/analytics/analyticsMetrics';
import { analyticsDict } from '@/constants/analytics.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useCorrelation } from '@/hooks/farm-owner/useAnalytics';
import { baseChartOptions } from '@/lib/chartTheme';
import LoadError from '@/components/ui/LoadError'

// Chỉ số môi trường đem so với tỷ lệ chim về
const CORRELATION_METRICS = ['humidity', 'temperature'] as const;
type CorrelationMetric = typeof CORRELATION_METRICS[number];

// Một ngày có đủ số đo môi trường và tỷ lệ chim về
interface CorrelationDay {
  date: string;
  x: number;
  y: number;
}

interface CorrelationCardProps {
  zoneId: string;
}

// Độ ẩm hoặc nhiệt độ trung bình ngày so với tỷ lệ chim về: một câu kết luận, hai nhóm ngày, cột từng ngày xếp từ thấp đến cao
export default function CorrelationCard({ zoneId }: CorrelationCardProps): JSX.Element {
  const { t, num, date } = useTranslation(analyticsDict);
  const [days, setDays] = useState<CorrelationDayOption>(30);
  const [metric, setMetric] = useState<CorrelationMetric>('humidity');
  const { data, isLoading, isError, error, refetch } = useCorrelation(zoneId, days);

  const dayOptions = CORRELATION_DAY_OPTIONS.map(value => ({ value, label: t('common.days', { n: value }) }));
  const metricUnit = metric === 'humidity' ? '%' : '°C';
  const lowerName = t(`correlation.group.${metric}.lower`);
  const upperName = t(`correlation.group.${metric}.upper`);

  // Chỉ giữ ngày có cả số đo môi trường và tỷ lệ chim về, xếp từ khô (mát) đến ẩm (nóng)
  const sortedDays = useMemo(() => {
    const result: CorrelationDay[] = [];
    for (const point of data?.points ?? []) {
      if (point.return_rate === null) continue;
      result.push({ date: point.date, x: metric === 'humidity' ? point.avg_humidity : point.avg_temperature, y: point.return_rate });
    }
    return result.sort((first, second) => first.x - second.x);
  }, [data, metric]);

  const coefficient = useMemo(
    () => pearsonCorrelation(sortedDays.map(day => day.x), sortedDays.map(day => day.y)),
    [sortedDays],
  );
  const groups = useMemo(() => splitDaysByMetric(sortedDays), [sortedDays]);
  const lowerCount = groups?.lower.count ?? 0;

  const metricText = useCallback((value: number) => `${num(value, 1)}${metricUnit}`, [num, metricUnit]);

  // Hai nhóm ngày hai màu, khớp với hai ô số ở trên
  const chartData = useMemo(() => ({
    labels: sortedDays.map(day => metricText(day.x)),
    datasets: [
      { label: lowerName, data: sortedDays.map((day, index) => (index < lowerCount ? day.y : null)), backgroundColor: SERIES_COLORS.reference, skipNull: true, ...BAR_MARK },
      { label: upperName, data: sortedDays.map((day, index) => (index >= lowerCount ? day.y : null)), backgroundColor: SERIES_COLORS.own, skipNull: true, ...BAR_MARK },
    ],
  }), [sortedDays, lowerCount, lowerName, upperName, metricText]);

  const chartOptions = useMemo(() => ({
    ...baseChartOptions,
    plugins: {
      ...baseChartOptions.plugins,
      legend: CHART_LEGEND,
      tooltip: {
        ...baseChartOptions.plugins.tooltip,
        filter: (item: TooltipItem<'bar'>) => item.raw !== null,
        callbacks: {
          title: (items: TooltipItem<'bar'>[]) => (items[0] ? date(sortedDays[items[0].dataIndex].date) : ''),
          label: (item: TooltipItem<'bar'>) => {
            const day = sortedDays[item.dataIndex];
            return [
              t('correlation.tooltipMetric', { metric: t(`metric.${metric}`), value: metricText(day.x) }),
              t('correlation.tooltipReturn', { value: num(day.y, 0) }),
            ];
          },
        },
      },
    },
    scales: {
      x: { ...baseChartOptions.scales.x, ticks: { ...baseChartOptions.scales.x.ticks, ...X_AXIS_TICKS }, title: axisTitle(t(`correlation.axisX.${metric}`)) },
      y: { ...baseChartOptions.scales.y, min: 0, title: axisTitle(t('correlation.axisY')) },
    },
  } as ChartOptions<'bar'>), [sortedDays, metric, metricText, t, num, date]);

  // Câu kết luận bằng lời thường; con số chuyên môn để trong nút (i)
  let verdict = t(`correlation.verdict.flat.${metric}`);
  let strengthLabel = '';
  if (coefficient !== null) {
    const strength = correlationStrength(coefficient);
    if (strength === 'none') {
      verdict = t(`correlation.verdict.none.${metric}`);
    } else {
      verdict = t(coefficient > 0 ? 'correlation.verdict.more' : 'correlation.verdict.less', { group: upperName });
      strengthLabel = t(`correlation.strength.${strength}`);
    }
  }

  const groupItem = (name: string, group: MetricDayGroup): StatItem => ({
    label: t('correlation.groupLabel', { group: name }),
    value: num(group.averageReturnRate, 0),
    unit: '%',
    sub: t('correlation.groupSub', { metric: t(`metric.${metric}`), min: num(group.min, 1), max: `${num(group.max, 1)}${metricUnit}`, n: num(group.count) }),
  });

  // Thân khung theo trạng thái tải, lỗi, chưa đủ dữ liệu
  let body = <LoadingSkeleton className="h-64 w-full" />;
  if (!isLoading && isError) {
    body = (
      <LoadError title={t('common.loadError')} error={error} onRetry={() => void refetch()} />
    );
  }
  if (!isLoading && !isError && !groups) {
    body = <ChartEmptyFrame message={t('correlation.emptyDesc')} className="h-64" />;
  }
  if (!isLoading && !isError && groups) {
    body = (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-body font-semibold text-charcoal">{verdict}</p>
          {strengthLabel && <Badge tone="neutral">{strengthLabel}</Badge>}
          {coefficient !== null && (
            <InfoTip>{t('correlation.expertNote', { value: `${coefficient >= 0 ? '+' : ''}${num(coefficient, 2)}` })}</InfoTip>
          )}
        </div>
        <StatStrip items={[groupItem(lowerName, groups.lower), groupItem(upperName, groups.upper)]} />
        <div className="h-64">
          <Bar data={chartData} options={chartOptions} />
        </div>
        <p className="text-small text-warmGray">{t('correlation.sample', { n: num(sortedDays.length), days })}</p>
      </>
    );
  }

  return (
    <FarmFrame
      title={t('correlation.title')}
      description={t('correlation.subtitle')}
      action={<SegmentedChips options={dayOptions} value={days} onChange={setDays} ariaLabel={t('correlation.title')} />}
      className="h-full"
    >
      {/* Chọn chỉ số môi trường */}
      <div className="flex flex-wrap gap-2">
        {CORRELATION_METRICS.map(option => (
          <FilterChip key={option} active={metric === option} label={t(`metric.${option}`)} onClick={() => setMetric(option)} />
        ))}
      </div>
      {body}
    </FarmFrame>
  );
}
