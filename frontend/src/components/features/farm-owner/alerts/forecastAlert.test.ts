import { describe, expect, it } from 'vitest';

import { MEASURED_POINTS, forecastChartData } from '@/components/features/farm-owner/alerts/forecastAlert';

const point = (minute: number, value: number) => ({ timestamp: `2026-12-10T08:${String(minute).padStart(2, '0')}:00.000Z`, value });

describe('forecastChartData', () => {
  it('nét dự báo nối từ điểm đo cuối', () => {
    const data = forecastChartData({ history: [point(0, 80), point(5, 79)], forecast: [point(10, 78), point(15, 77)], alpha: 0.5, beta: 0.1, mae30: null, mae60: null });
    expect(data.measured).toEqual([80, 79, null, null]);
    expect(data.predicted).toEqual([null, 79, 78, 77]);
  });

  it('chỉ giữ 2 giờ đo cuối', () => {
    const history = Array.from({ length: 40 }, (_, index) => ({ timestamp: String(index), value: index }));
    const data = forecastChartData({ history, forecast: [], alpha: 0.5, beta: 0.1, mae30: null, mae60: null });
    expect(data.measured).toHaveLength(MEASURED_POINTS);
    expect(data.measured[0]).toBe(16);
  });
});
