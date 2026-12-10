import { describe, expect, it } from 'vitest';

import type { BirdCountDailyRecord } from '@/apis/farm-owner/analytics.api';
import {
  alignOutdoorWeather,
  changingLabelIndexes,
  correlationStrength,
  birdCountDayWindows,
  groupBucketsByHour,
  mergeBirdCountBuckets,
  sumBucketsBetween,
  sumTodayBirdCounts,
  isOutsideRange,
  metricThresholdRange,
  pearsonCorrelation,
  splitDaysByMetric,
  summarizeWeeklyReturnRates,
  totalRainfall,
} from '@/components/features/farm-owner/analytics/analyticsMetrics';
import type { Thresholds } from '@/types';

const THRESHOLDS: Thresholds = {
  temp_min: 27, temp_max: 31,
  humidity_min: 75, humidity_max: 90,
  light_max: 5, nh3_max: 10, co2_max: 1500,
};

// Bản ghi đếm chim theo ngày cho test
function dailyRecord(date: string, returnRate: number | null): BirdCountDailyRecord {
  return { date, morning_exit: 100, evening_entry: 90, return_rate: returnRate };
}

describe('pearsonCorrelation', () => {
  it('trả 1 với 2 chuỗi cùng chiều tuyệt đối', () => {
    expect(pearsonCorrelation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
  });

  it('trả -1 với 2 chuỗi ngược chiều', () => {
    expect(pearsonCorrelation([1, 2, 3], [6, 4, 2])).toBeCloseTo(-1);
  });

  it('trả null khi thiếu điểm hoặc một chuỗi không đổi', () => {
    expect(pearsonCorrelation([1], [1])).toBeNull();
    expect(pearsonCorrelation([1, 2, 3], [5, 5, 5])).toBeNull();
  });
});

describe('correlationStrength', () => {
  it('xếp mức theo trị tuyệt đối', () => {
    expect(correlationStrength(-0.8)).toBe('strong');
    expect(correlationStrength(0.5)).toBe('moderate');
    expect(correlationStrength(0.25)).toBe('weak');
    expect(correlationStrength(0.1)).toBe('none');
  });
});

describe('summarizeWeeklyReturnRates', () => {
  it('gộp theo tuần bắt đầu thứ Hai và bỏ ngày chưa có số đếm', () => {
    const weeks = summarizeWeeklyReturnRates([
      dailyRecord('2026-10-19', 80),
      dailyRecord('2026-10-21', 90),
      dailyRecord('2026-10-22', null),
      dailyRecord('2026-10-12', 70),
    ]);
    expect(weeks).toEqual([
      { weekStart: '2026-10-12', averageReturnRate: 70, dayCount: 1 },
      { weekStart: '2026-10-19', averageReturnRate: 85, dayCount: 2 },
    ]);
  });

  it('trả mảng rỗng khi chưa có ngày nào có số đếm', () => {
    expect(summarizeWeeklyReturnRates([dailyRecord('2026-10-19', null)])).toEqual([]);
  });
});

describe('metricThresholdRange và isOutsideRange', () => {
  it('nhiệt độ có 2 đầu ngưỡng', () => {
    const range = metricThresholdRange('temperature', THRESHOLDS);
    expect(isOutsideRange(26.5, range)).toBe(true);
    expect(isOutsideRange(29, range)).toBe(false);
    expect(isOutsideRange(31.5, range)).toBe(true);
  });

  it('NH3 chỉ có trần', () => {
    const range = metricThresholdRange('nh3_ppm', THRESHOLDS);
    expect(range).toEqual({ max: 10 });
    expect(isOutsideRange(0, range)).toBe(false);
    expect(isOutsideRange(12, range)).toBe(true);
  });
});

describe('groupBucketsByHour', () => {
  it('cộng các khoảng 5 phút cùng giờ và xếp giờ cũ trước', () => {
    const firstHour = new Date(2026, 9, 22, 18, 0);
    const secondHour = new Date(2026, 9, 22, 19, 0);
    const bucketAt = (hour: Date, minute: number, entry: number, exit: number) => ({
      bucket_start: new Date(hour.getTime() + minute * 60_000).toISOString(),
      entry_count: entry,
      exit_count: exit,
    });
    const hours = groupBucketsByHour([
      bucketAt(secondHour, 5, 40, 2),
      bucketAt(firstHour, 0, 10, 1),
      bucketAt(firstHour, 55, 20, 3),
    ]);
    expect(hours).toEqual([
      { hourStart: firstHour.toISOString(), entryCount: 30, exitCount: 4 },
      { hourStart: secondHour.toISOString(), entryCount: 40, exitCount: 2 },
    ]);
  });
});

describe('sumBucketsBetween', () => {
  const bucket = (start: string, exit: number, entry: number) => ({ bucket_start: start, exit_count: exit, entry_count: entry });
  const buckets = [
    bucket('2026-12-08T16:55:00.000Z', 9, 9),
    bucket('2026-12-08T17:00:00.000Z', 3, 1),
    bucket('2026-12-09T01:00:00.000Z', 0, 0),
    bucket('2026-12-09T10:00:00.000Z', 2, 7),
  ];

  it('cộng mọi số đếm 5 phút từ đầu tới cuối khoảng, không theo phiên; mốc cuối không tính', () => {
    const from = Date.parse('2026-12-08T17:00:00.000Z');
    expect(sumBucketsBetween(buckets, from, Date.parse('2026-12-09T17:00:00.000Z'))).toEqual({ exit: 5, entry: 8, hasData: true });
    expect(sumBucketsBetween(buckets, from, Date.parse('2026-12-09T10:00:00.000Z'))).toEqual({ exit: 3, entry: 1, hasData: true });
  });

  it('khoảng chỉ có số đếm 0 con vẫn là có tin; không có số đếm nào là chưa có tin', () => {
    expect(sumBucketsBetween(buckets, Date.parse('2026-12-09T00:00:00.000Z'), Date.parse('2026-12-09T02:00:00.000Z'))).toEqual({ exit: 0, entry: 0, hasData: true });
    expect(sumBucketsBetween(buckets, Date.parse('2026-12-10T00:00:00.000Z'), Date.parse('2026-12-11T00:00:00.000Z'))).toEqual({ exit: 0, entry: 0, hasData: false });
  });
});

describe('birdCountDayWindows', () => {
  const iso = (ms: number) => new Date(ms).toISOString();

  it('hôm nay bắt đầu lúc 0 giờ Việt Nam (17:00 UTC hôm trước), không theo múi giờ trình duyệt', () => {
    // 09/12 06:32 giờ Việt Nam
    const windows = birdCountDayWindows(Date.parse('2026-12-08T23:32:10.000Z'));
    expect(iso(windows.today.from)).toBe('2026-12-08T17:00:00.000Z');
    expect(iso(windows.yesterday.from)).toBe('2026-12-07T17:00:00.000Z');
  });

  it('hôm nay và hôm qua cùng cắt ở đầu khoảng 5 phút đang chạy (khoảng đó AI node chưa gửi)', () => {
    const windows = birdCountDayWindows(Date.parse('2026-12-08T23:32:10.000Z'));
    expect(iso(windows.today.to)).toBe('2026-12-08T23:30:00.000Z');
    expect(iso(windows.yesterday.to)).toBe('2026-12-07T23:30:00.000Z');
    // Khoảng 23:30 hôm qua đã có số nhưng không tính, để hai bên cùng số khoảng
    const buckets = [
      { bucket_start: '2026-12-07T23:25:00.000Z', exit_count: 4, entry_count: 0 },
      { bucket_start: '2026-12-07T23:30:00.000Z', exit_count: 50, entry_count: 0 },
    ];
    expect(sumBucketsBetween(buckets, windows.yesterday.from, windows.yesterday.to).exit).toBe(4);
  });

  it('ngay sau 0 giờ Việt Nam là ngày mới', () => {
    const windows = birdCountDayWindows(Date.parse('2026-12-08T17:00:01.000Z'));
    expect(iso(windows.today.from)).toBe('2026-12-08T17:00:00.000Z');
  });
});

describe('mergeBirdCountBuckets', () => {
  it('cộng các nhà theo cùng mốc thời gian', () => {
    const merged = mergeBirdCountBuckets([
      [{ bucket_start: '2026-10-22T11:00:00.000Z', entry_count: 5, exit_count: 1 }],
      [
        { bucket_start: '2026-10-22T11:00:00.000Z', entry_count: 3, exit_count: 2 },
        { bucket_start: '2026-10-22T10:55:00.000Z', entry_count: 1, exit_count: 0 },
      ],
    ]);
    expect(merged).toEqual([
      { bucket_start: '2026-10-22T10:55:00.000Z', entry_count: 1, exit_count: 0 },
      { bucket_start: '2026-10-22T11:00:00.000Z', entry_count: 8, exit_count: 3 },
    ]);
  });
});

describe('sumTodayBirdCounts', () => {
  // Số đếm hôm nay của 1 nhà cho test
  const house = (netExit: number, netEntry: number, hasBoth: boolean, updatedAt: string | null) => ({
    house_id: 'h', date: '2026-10-22', updated_at: updatedAt,
    morning_entry: 1, morning_exit: netExit + 1, evening_entry: netEntry + 1, evening_exit: 1,
    net_exit: netExit, net_entry: netEntry, return_rate: null,
    has_morning: hasBoth, has_evening: hasBoth,
  });

  it('tính lại tỷ lệ về từ RA sáng và VỀ chiều của các nhà đủ 2 phiên', () => {
    const today = sumTodayBirdCounts([house(100, 90, true, '2026-10-22T10:00:00Z'), house(100, 70, true, '2026-10-22T11:00:00Z'), house(50, 0, false, null)]);
    expect(today.returnRate).toBeCloseTo(80);
    expect(today.morningExit).toBe(101 + 101 + 51);
    expect(today.updatedAt).toBe('2026-10-22T11:00:00Z');
  });

  it('chưa nhà nào đủ 2 phiên thì tỷ lệ về là null', () => {
    expect(sumTodayBirdCounts([house(100, 0, false, null)]).returnRate).toBeNull();
  });
});

describe('thời tiết ngoài trời cạnh số đo trong nhà (ANALYTICS-FR-013)', () => {
  const point = (timestamp: string, precipitation: number | null) =>
    ({ timestamp, temperature: 27, humidity: 85, precipitation_mm: precipitation });

  const HOUR = 3600_000;

  it('mỗi mốc trong nhà nhận thời tiết của giờ phủ nó; mốc trước giờ đầu hoặc rơi vào giờ thiếu thì null', () => {
    const outdoor = [point('2026-11-18T02:00:00.000Z', 1), point('2026-11-18T05:00:00.000Z', 0)];
    const timestamps = ['2026-11-18T01:48:00.000Z', '2026-11-18T02:00:00.000Z', '2026-11-18T02:48:00.000Z', '2026-11-18T03:00:00.000Z', '2026-11-18T05:12:00.000Z'];
    expect(alignOutdoorWeather(timestamps, outdoor, HOUR)).toEqual([null, outdoor[0], outdoor[0], null, outdoor[1]]);
  });

  it('khoảng 1h: giờ đã qua chứa đầu khoảng phủ các mốc trong giờ đó, giờ hiện tại chưa có thì null', () => {
    const outdoor = [point('2026-11-18T09:00:00.000Z', 0)];
    const aligned = alignOutdoorWeather(['2026-11-18T09:20:00.000Z', '2026-11-18T09:59:00.000Z', '2026-11-18T10:05:00.000Z'], outdoor, HOUR);
    expect(aligned).toEqual([outdoor[0], outdoor[0], null]);
  });

  it('bucket dài hơn 1 giờ (30d): điểm phủ đúng bucket của nó', () => {
    const sixHours = 6 * HOUR;
    const outdoor = [point('2026-11-18T00:00:00.000Z', 2)];
    expect(alignOutdoorWeather(['2026-11-18T00:00:00.000Z', '2026-11-18T06:00:00.000Z'], outdoor, sixHours)).toEqual([outdoor[0], null]);
  });

  it('cộng mưa các giờ có số; không giờ nào có số mưa thì null, không phải 0', () => {
    expect(totalRainfall([point('a', 1.2), point('b', null), point('c', 0.3)])).toBeCloseTo(1.5);
    expect(totalRainfall([point('a', null)])).toBeNull();
    expect(totalRainfall([])).toBeNull();
  });
});

describe('splitDaysByMetric', () => {
  it('chia đôi theo độ ẩm, ngày lẻ vào nửa cao', () => {
    const days = [{ x: 65, y: 40 }, { x: 68, y: 90 }, { x: 69, y: 100 }, { x: 70, y: 300 }, { x: 71, y: 200 }];
    expect(splitDaysByMetric(days)).toEqual({
      lower: { min: 65, max: 68, averageReturnRate: 65, count: 2 },
      upper: { min: 69, max: 71, averageReturnRate: 200, count: 3 },
    });
  });

  it('dưới 2 ngày thì không chia', () => {
    expect(splitDaysByMetric([{ x: 65, y: 40 }])).toBeNull();
  });
});

describe('changingLabelIndexes', () => {
  it('ghi mỗi ngày một lần dù nhiều điểm cùng ngày', () => {
    const labels = ['03/12', '03/12', '03/12', '04/12', '04/12', '05/12'];
    expect([...changingLabelIndexes(labels, 8)]).toEqual([0, 3, 5]);
  });

  it('nhiều nhãn hơn giới hạn thì cách đều', () => {
    const labels = Array.from({ length: 10 }, (_, index) => `${index}:00`);
    expect([...changingLabelIndexes(labels, 4)]).toEqual([0, 3, 6, 9]);
  });
});
