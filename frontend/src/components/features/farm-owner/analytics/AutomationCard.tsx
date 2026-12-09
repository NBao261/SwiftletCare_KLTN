import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Chart as ChartInstance, Plugin } from 'chart.js';

import { Button, ChartEmptyFrame, EmptyState, LoadingSkeleton } from '@/components/ui';
import FarmFrame from '@/components/features/farm-owner/farms/FarmFrame';
import { useOpenZoneTuning } from '@/hooks/shared/useOpenZoneTuning';
import LineChartPanel from '@/components/features/farm-owner/analytics/LineChartPanel';
import SegmentedChips from '@/components/features/farm-owner/analytics/SegmentedChips';
import StatStrip from '@/components/common/StatStrip';
import { ANALYTICS_RANGES, SERIES_COLORS, labelForRange } from '@/components/features/farm-owner/analytics/analytics.constants';
import { analyticsDict } from '@/constants/analytics.i18n';
import { NO_VALUE } from '@/constants/display';
import { usePermission } from '@/hooks/common/usePermission';
import { useTranslation } from '@/hooks/common/useTranslation';
import { useAutonomy, useControlPerformance } from '@/hooks/farm-owner/useAnalytics';
import { CHART_COLORS } from '@/lib/chartTheme';
import type { AnalyticsRange, ControlPerformanceResponse } from '@/apis/farm-owner/analytics.api';
import SimulatedBadge from '@/components/common/SimulatedBadge';

// Vạch dọc nét đứt tại các lần chỉnh hệ số để so hành vi trước và sau
function tuningMarkersPlugin(indices: number[], label: string): Plugin<'line'> {
  return {
    id: 'tuningMarkers',
    afterDatasetsDraw(chart: ChartInstance<'line'>) {
      const { ctx, chartArea, scales } = chart;
      if (!chartArea || !scales.x) return;
      ctx.save();
      ctx.strokeStyle = CHART_COLORS.graphite;
      ctx.fillStyle = CHART_COLORS.graphite;
      ctx.setLineDash([4, 4]);
      ctx.font = '10px "Plus Jakarta Sans", sans-serif';
      for (const index of indices) {
        const x = scales.x.getPixelForValue(index);
        ctx.beginPath();
        ctx.moveTo(x, chartArea.top);
        ctx.lineTo(x, chartArea.bottom);
        ctx.stroke();
        ctx.fillText(label, x + 4, chartArea.top + 10);
      }
      ctx.restore();
    },
  };
}

// Vị trí bucket đầu tiên từ mỗi lần chỉnh hệ số trở đi, duyệt 2 con trỏ nên O(n + m)
function tuningMarkerIndices(data: ControlPerformanceResponse | undefined): number[] {
  if (!data) return [];
  const changeTimes = data.tuning_changes.map(change => change.changed_at).sort();
  const indices: number[] = [];
  let seriesIndex = 0;
  for (const changeTime of changeTimes) {
    while (seriesIndex < data.series.length && data.series[seriesIndex].timestamp < changeTime) seriesIndex += 1;
    if (seriesIndex >= data.series.length) break;
    if (indices[indices.length - 1] !== seriesIndex) indices.push(seriesIndex);
  }
  return indices;
}

interface AutomationCardProps {
  zoneId: string;
  // Tab Nhật ký rơ-le của trang Zone; không truyền khi vai trò không mở được trang đó
  relayLogPath?: string;
}

// Hiệu quả vận hành tự động: tỷ lệ tự động, % trong ngưỡng, độ ẩm và mức chạy của phun sương, quạt
export default function AutomationCard({ zoneId, relayLogPath }: AutomationCardProps): JSX.Element {
  const navigate = useNavigate();
  const { t, num, exact } = useTranslation(analyticsDict);
  // Chuyên gia mở trang để chỉnh; chủ nhà yến chỉ xem hệ số
  const isExpert = usePermission('DOMAIN_EXPERT');
  const canTune = usePermission('FARM_OWNER') || isExpert;
  const [range, setRange] = useState<AnalyticsRange>('24h');
  const openZoneTuning = useOpenZoneTuning();
  const autonomy = useAutonomy(zoneId, range);
  const performance = useControlPerformance(zoneId, range);
  const data = performance.data;
  const stats = data?.stats ?? null;

  const rangeOptions = ANALYTICS_RANGES.map(value => ({ value, label: t(`range.${value}`) }));

  // Số 1 chữ số lẻ, chưa có thì gạch ngang
  const oneDecimal = (value: number | null | undefined): string => {
    if (value === null || value === undefined) return NO_VALUE;
    return num(value, 1);
  };

  const model = useMemo(() => {
    const series = data?.series ?? [];
    return {
      labels: series.map(point => labelForRange(point.timestamp, range)),
      humidity: [{ label: t('chart.humidity'), data: series.map(point => point.humidity ?? null), color: SERIES_COLORS.own }],
      power: [
        { label: t('chart.misting'), data: series.map(point => point.misting_pct ?? null), color: SERIES_COLORS.own },
        { label: t('chart.ventilation'), data: series.map(point => point.ventilation_pct ?? null), color: SERIES_COLORS.secondary, isDashed: true },
      ],
    };
  }, [data, range, t]);

  const markerIndices = useMemo(() => tuningMarkerIndices(data), [data]);
  const plugins = useMemo(() => [tuningMarkersPlugin(markerIndices, t('chart.tuningMarker'))], [markerIndices, t]);
  const humidityBand = useMemo(
    () => (data ? { min: data.thresholds.humidity_min, max: data.thresholds.humidity_max } : undefined),
    [data],
  );

  const isLoading = autonomy.isLoading || performance.isLoading;
  const isError = autonomy.isError || performance.isError;
  const tuning = data?.fuzzy_tuning;

  // Thân khung theo trạng thái tải, lỗi, rỗng
  let body = (
    <div className="flex flex-col gap-5">
      <StatStrip
        items={[
          {
            label: t('automation.autoLabel'),
            value: oneDecimal(autonomy.data?.auto_mode_pct),
            unit: '%',
            sub: autonomy.data
              ? t('automation.autoSub', { count: num(autonomy.data.override_count), minutes: num(autonomy.data.manual_minutes) })
              : t('automation.noValueSub'),
          },
          {
            label: t('automation.humidityLabel'),
            value: oneDecimal(stats?.humidityInRangePct),
            unit: '%',
            sub: data ? t('automation.rangeSub', { min: data.thresholds.humidity_min, max: data.thresholds.humidity_max, unit: '%' }) : t('automation.noValueSub'),
          },
          {
            label: t('automation.temperatureLabel'),
            value: oneDecimal(stats?.temperatureInRangePct),
            unit: '%',
            sub: data ? t('automation.rangeSub', { min: data.thresholds.temp_min, max: data.thresholds.temp_max, unit: '°C' }) : t('automation.noValueSub'),
          },
          {
            label: t('automation.switchLabel'),
            value: t('automation.switchValue', {
              misting: oneDecimal(stats?.mistingSwitchesPerHour),
              ventilation: oneDecimal(stats?.ventilationSwitchesPerHour),
            }),
            sub: t('automation.switchSub'),
          },
        ]}
      />

      {data && stats ? (
        <div className="flex flex-col gap-4">
          <p className="text-small text-warmGray">{t('automation.chartHint')}</p>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <LineChartPanel
              title={t('automation.humidityChart')}
              unit="%"
              labels={model.labels}
              series={model.humidity}
              band={humidityBand}
              plugins={plugins}
              pluginKey={markerIndices.join(',')}
              formatValue={value => exact(value, 1)}
            />
            <LineChartPanel
              title={t('automation.powerChart')}
              unit="%"
              labels={model.labels}
              series={model.power}
              yMin={0}
              yMax={100}
              plugins={plugins}
              pluginKey={markerIndices.join(',')}
              formatValue={value => exact(value, 0)}
            />
          </div>
        </div>
      ) : (
        <ChartEmptyFrame message={t('automation.empty')} className="h-64" />
      )}
    </div>
  );
  if (isLoading) body = <LoadingSkeleton className="h-96 w-full" />;
  if (isError) {
    body = (
      <EmptyState
        title={t('common.loadError')}
        action={(
          <Button variant="secondary" size="sm" onClick={() => { void autonomy.refetch(); void performance.refetch(); }}>
            {t('common.retry')}
          </Button>
        )}
      />
    );
  }

  return (
    <FarmFrame
      title={t('automation.title')}
      description={t('automation.subtitle')}
      action={<SegmentedChips options={rangeOptions} value={range} onChange={setRange} ariaLabel={t('range.label')} />}
    >
      {body}

      {/* Tiến độ tới mốc bảo trì theo thời gian chạy của từng thiết bị */}
      {data && data.relay_usage.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-warmGray/15 pt-4">
          <p className="label-caption">{t('automation.maintenanceTitle')}</p>
          {/* Lưới 3 cột (thiết bị · Bơm · Quạt): mỗi thiết bị một dòng, Bơm và Quạt thẳng cột giữa các dòng; màn hẹp xếp dọc */}
          <div className="grid grid-cols-1 gap-x-6 gap-y-2 text-small text-charcoal sm:grid-cols-[max-content_max-content_max-content]">
          {data.relay_usage.map(usage => (
            <div key={usage.device_id} className="contents">
              <span className="inline-flex items-center gap-1.5 font-semibold">{usage.device_id}<SimulatedBadge simulated={usage.simulated} /></span>
              <span>
                {t('automation.maintenancePump', {
                  hours: num(usage.misting.hours),
                  hourLimit: num(data.service_limits.misting.hours),
                  switches: num(usage.misting.switches),
                  switchLimit: num(data.service_limits.misting.switches),
                })}
              </span>
              <span>
                {t('automation.maintenanceFan', {
                  hours: num(usage.ventilation.hours),
                  hourLimit: num(data.service_limits.ventilation.hours),
                  switches: num(usage.ventilation.switches),
                  switchLimit: num(data.service_limits.ventilation.switches),
                })}
              </span>
            </div>
          ))}
          </div>
        </div>
      )}

      {/* Hệ số đang áp dụng; bên phải là chỗ xem từng lần đổi rơ-le và nút chỉnh hệ số */}
      {(tuning || relayLogPath) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-warmGray/15 pt-4">
          <p className="text-small text-warmGray">
            {tuning && t('automation.coefficients', {
              humidityBand: exact(tuning.fuzzy_humidity_band, 1),
              temperatureBand: exact(tuning.fuzzy_temp_band, 1),
              fanDryLevel: num(tuning.fuzzy_fan_dry_level),
              window: num(tuning.fuzzy_window_sec),
              filter: tuning.fuzzy_input_filter === false ? t('automation.filterOff') : t('automation.filterOn'),
            })}
            {tuning && stats && ` · ${t('automation.samples', { n: num(stats.sampleCount) })}`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {relayLogPath && (
              <Button size="sm" variant="secondary" onClick={() => navigate(relayLogPath)}>
                {t('automation.relayLog')}
              </Button>
            )}
            {canTune && tuning && (
              <Button size="sm" variant="secondary" disabled={!openZoneTuning} onClick={() => openZoneTuning?.(zoneId)}>
                {isExpert ? t('automation.tune') : t('automation.viewTuning')}
              </Button>
            )}
          </div>
        </div>
      )}
    </FarmFrame>
  );
}
