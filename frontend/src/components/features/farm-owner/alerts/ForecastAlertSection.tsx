import { useMemo } from 'react';

import LineChartPanel from '@/components/features/farm-owner/analytics/LineChartPanel';
import { SERIES_COLORS } from '@/components/features/farm-owner/analytics/analytics.constants';
import { forecastChartData } from '@/components/features/farm-owner/alerts/forecastAlert';
import { ChartEmptyFrame, LoadingSkeleton } from '@/components/ui';
import LoadError from '@/components/ui/LoadError';
import { alertsDict } from '@/constants/alerts.i18n';
import { isAlertFinished } from '@/constants/severity';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useForecast } from '@/hooks/farm-owner/useAnalytics';
import { CHART_COLORS } from '@/lib/chartTheme';
import { formatHourMinute } from '@/lib/i18n';
import type { Alert } from '@/types';

type ForecastMetric = 'humidity' | 'temperature';
const UNIT: Record<ForecastMetric, string> = { humidity: '%', temperature: '°C' };

// Phần dự báo của cảnh báo "Sắp vượt ngưỡng": còn mở thì vẽ dự báo mới nhất, đã đóng thì ghi kết quả số đo
export default function ForecastAlertSection({ alert }: { alert: Alert }): JSX.Element | null {
  const { t, exact } = useTranslation(alertsDict);
  const isOpen = !isAlertFinished(alert.status);
  const { data, isLoading, isError, error, refetch } = useForecast(isOpen ? alert.zone_id : undefined);
  const predictedAtAlert = alert.metadata?.predicted as { metric?: ForecastMetric } | undefined;
  const metric: ForecastMetric = predictedAtAlert?.metric === 'temperature' ? 'temperature' : 'humidity';
  const unit = UNIT[metric];
  const forecast = data?.[metric] ?? null;

  const chart = useMemo(() => {
    if (!forecast) return null;
    const { times, measured, predicted } = forecastChartData(forecast);
    return {
      labels: times.map(formatHourMinute),
      series: [
        { label: t('forecast.measured'), data: measured, color: SERIES_COLORS.own },
        { label: t('forecast.predicted'), data: predicted, color: SERIES_COLORS.own, isDashed: true },
      ],
    };
  }, [forecast, t]);

  // Cảnh báo đã đóng: số đo đã quyết, không vẽ dự báo của lúc này
  if (!isOpen) {
    const outcome = alert.metadata?.outcome;
    if (outcome !== 'REACHED' && outcome !== 'NOT_REACHED') return null;
    return (
      <section className="flex flex-col gap-2">
        <h3 className="text-h3 text-charcoal">{t('forecast.resultTitle')}</h3>
        <p className="text-sm text-charcoal">{t(`forecast.outcome.${outcome}`)}</p>
      </section>
    );
  }

  const withUnit = (value: number) => `${exact(value, 1)}${unit}`;
  let body = <LoadingSkeleton className="h-56 w-full" />;
  if (!isLoading && isError) body = <LoadError title={t('forecast.loadFailed')} error={error} onRetry={() => void refetch()} />;
  if (!isLoading && !isError && !chart) body = <ChartEmptyFrame message={t('forecast.empty')} className="h-52" />;
  if (!isLoading && !isError && chart && data) {
    const limits = data.thresholds[metric];
    const predicted = data.predicted?.metric === metric ? data.predicted : null;
    const sentence = predicted
      ? t(predicted.direction === 'above' ? 'forecast.breachUp' : 'forecast.breachDown', {
        metric: t(`forecast.metric.${metric}`), value: withUnit(predicted.value), minutes: predicted.minutes_ahead, limit: withUnit(predicted.limit),
      })
      : t('forecast.noBreach');
    body = (
      <>
        <p className="text-sm font-semibold text-charcoal">{sentence}</p>
        <LineChartPanel
          title={t(`forecast.chart.${metric}`)}
          unit={unit}
          labels={chart.labels}
          series={chart.series}
          band={{ min: limits.min, max: limits.max, label: t('forecast.band', { min: limits.min, max: withUnit(limits.max) }) }}
          outOfRange={{ color: CHART_COLORS.climateOrange, label: t('forecast.outsideRange') }}
          formatValue={value => exact(value, 1)}
          heightClass="h-52"
        />
        {forecast?.mae60 != null && <p className="text-small text-warmGray">{t('forecast.error', { value: withUnit(forecast.mae60) })}</p>}
        <p className="text-small text-warmGray">{t('forecast.basis')}</p>
      </>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-h3 text-charcoal">{t('forecast.title')}</h3>
      {body}
    </section>
  );
}
