import type { MetricForecast } from '@/apis/farm-owner/analytics.api';

// Phần đã đo hiện trên biểu đồ: 24 điểm 5 phút = 2 giờ
export const MEASURED_POINTS = 24;

// Hai đường trên cùng trục thời gian: đã đo (2 giờ cuối) và dự báo nối tiếp từ điểm đo cuối
export function forecastChartData(forecast: MetricForecast): { times: string[]; measured: Array<number | null>; predicted: Array<number | null> } {
  const history = forecast.history.slice(-MEASURED_POINTS);
  const times = [...history.map(point => point.timestamp), ...forecast.forecast.map(point => point.timestamp)];
  const last = history.length - 1;
  return {
    times,
    measured: times.map((_, index) => (index <= last ? history[index].value : null)),
    predicted: times.map((_, index) => {
      if (index < last) return null;
      if (index === last) return history[last].value;
      return forecast.forecast[index - last - 1].value;
    }),
  };
}
