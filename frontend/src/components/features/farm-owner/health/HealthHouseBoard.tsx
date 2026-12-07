import { useMemo, useState } from 'react';
import { CheckIcon, ClockIcon, EyeIcon, MinusIcon, WarningIcon, type Icon } from '@phosphor-icons/react';

import HealthStatusBadge from '@/components/common/HealthStatusBadge';
import { formatHealthReason, isRatingDeadlineNear, lastRatingDay, shiftDate } from '@/components/common/healthDay.utils';
import { Badge, Button, type BadgeTone } from '@/components/ui';
import { NO_VALUE } from '@/constants/display';
import { healthDict } from '@/constants/health.i18n';
import { useTranslation } from '@/hooks/common/useTranslation';
import { cn } from '@/lib/cn';
import type { HealthLevel, HealthReason, HealthSource, HealthStatus, HouseHealthDay } from '@/types';

const STATUSES: HealthStatus[] = ['GOOD', 'WATCH', 'ACTION', 'INSUFFICIENT_DATA'];
const SOURCES: HealthSource[] = ['environment', 'air', 'flock', 'noise'];
const LEVEL_TONE: Record<HealthLevel, BadgeTone> = { NORMAL: 'positive', SLIGHT: 'warning', CLEAR: 'critical' };

// Mỗi trạng thái có màu và biểu tượng riêng: không chỉ dựa vào màu
const STATUS_STYLE: Record<HealthStatus, { className: string; Glyph: Icon }> = {
  GOOD: { className: 'bg-accent-600 text-charcoal', Glyph: CheckIcon },
  WATCH: { className: 'bg-climateOrange/20 text-climateOrange', Glyph: EyeIcon },
  ACTION: { className: 'bg-alertRed text-white', Glyph: WarningIcon },
  INSUFFICIENT_DATA: { className: 'bg-warmGray/15 text-warmGray', Glyph: MinusIcon },
};

// Nền và viền thẻ nguồn theo mức: lệch rõ đỏ, lệch nhẹ cam, không xét viền đứt
const CARD_TONE: Record<HealthLevel | 'none', string> = {
  NORMAL: 'border-warmGray/15 bg-warmGray/[0.04]',
  SLIGHT: 'border-climateOrange/40 bg-climateOrange/[0.06]',
  CLEAR: 'border-alertRed/40 bg-alertRed/[0.05]',
  none: 'border-dashed border-warmGray/30',
};

interface HouseEntry {
  id: string;
  name: string;
  byDate: Map<string, HouseHealthDay>;
  pendingCount: number;
}

interface HealthHouseBoardProps {
  // Mọi ngày trong khoảng đang xem, của mọi nhà đang lọc
  days: HouseHealthDay[];
  from: string;
  to: string;
  // Chuyên gia chỉ xem: không có số ngày chưa đánh giá và nút Đánh giá
  canRate: boolean;
  onRate: (day: HouseHealthDay) => void;
  onView: (day: HouseHealthDay) => void;
}

// Đánh giá theo ngày: số ngày theo trạng thái; trái là danh sách nhà, phải là các ngày và chi tiết ngày đang chọn của nhà đó
export default function HealthHouseBoard({ days, from, to, canRate, onRate, onView }: HealthHouseBoardProps): JSX.Element | null {
  const { t, num } = useTranslation(healthDict);
  const [pickedHouseId, setPickedHouseId] = useState('');
  const [pickedDayId, setPickedDayId] = useState('');

  const counts = useMemo(() => {
    const result: Record<HealthStatus, number> = { GOOD: 0, WATCH: 0, ACTION: 0, INSUFFICIENT_DATA: 0 };
    for (const day of days) result[day.current_status] += 1;
    return result;
  }, [days]);

  // Các ngày từ đầu đến cuối khoảng, cũ bên trái mới bên phải
  const dates = useMemo(() => {
    const list: string[] = [];
    for (let cursor = from; cursor <= to; cursor = shiftDate(cursor, 1)) list.push(cursor);
    return list;
  }, [from, to]);

  // Mỗi nhà một thẻ, theo tên nhà
  const houses = useMemo(() => {
    const byHouse = new Map<string, HouseEntry>();
    for (const day of days) {
      const entry = byHouse.get(day.house_id) ?? { id: day.house_id, name: day.house_name, byDate: new Map<string, HouseHealthDay>(), pendingCount: 0 };
      entry.byDate.set(day.date, day);
      if (day.my_rating_state === 'PENDING') entry.pendingCount += 1;
      byHouse.set(day.house_id, entry);
    }
    return [...byHouse.values()].sort((left, right) => left.name.localeCompare(right.name, 'vi'));
  }, [days]);

  if (houses.length === 0) return null;

  // Nhà đang chọn: nhà người dùng bấm, chưa bấm thì nhà đầu tiên
  const house = houses.find(item => item.id === pickedHouseId) ?? houses[0];
  // Ngày đang chọn của nhà đó: ngày người dùng bấm, chưa bấm thì ngày gần nhất
  const houseDays = [...house.byDate.values()];
  const latest = houseDays.reduce((newest, day) => (day.date > newest.date ? day : newest), houseDays[0]);
  const selected = houseDays.find(day => day._id === pickedDayId) ?? latest;

  return (
    <div className="flex flex-col gap-5">
      {/* Số ngày theo trạng thái; rê chuột xem trạng thái đó tính thế nào */}
      <ul className="flex flex-wrap items-center gap-x-6 gap-y-2 text-small text-warmGray" aria-label={t('board.counts')}>
        {STATUSES.map(status => {
          const { className, Glyph } = STATUS_STYLE[status];
          return (
            <li key={status} title={t(`systemHint.${status}`)} className="inline-flex items-center gap-2">
              <span aria-hidden="true" className={cn('flex h-6 w-6 items-center justify-center rounded-md', className)}><Glyph size={14} weight="bold" /></span>
              {t(`status.${status}`)}
              <span className="text-body font-bold tabular-nums text-charcoal">{num(counts[status])}</span>
            </li>
          );
        })}
      </ul>

      <div className={cn('grid grid-cols-1 gap-5', houses.length > 1 && 'lg:grid-cols-[minmax(15rem,3fr)_minmax(0,9fr)]')}>
        {/* Danh sách nhà: chỉ hiện khi đang xem từ 2 nhà */}
        {houses.length > 1 && (
          <ul className="flex flex-col gap-2" aria-label={t('board.houses')}>
            {houses.map(item => (
              <li key={item.id}>
                <HouseCard
                  house={item}
                  dates={dates}
                  canRate={canRate}
                  isSelected={item.id === house.id}
                  onPick={() => {
                    setPickedHouseId(item.id);
                    setPickedDayId('');
                  }}
                />
              </li>
            ))}
          </ul>
        )}

        <section className="flex min-w-0 flex-col gap-5 rounded-2xl border border-warmGray/15 p-5" aria-label={house.name}>
          <div className="flex flex-col gap-3">
            <h3 className="text-h3 text-charcoal">{house.name}</h3>
            <div className="flex flex-wrap gap-2">
              {dates.map(dateValue => {
                const day = house.byDate.get(dateValue);
                return <DayCell key={dateValue} dateValue={dateValue} day={day} isSelected={day?._id === selected._id} onPick={picked => setPickedDayId(picked._id)} />;
              })}
            </div>
          </div>
          <SelectedDay day={selected} canRate={canRate} onRate={onRate} onView={onView} />
        </section>
      </div>
    </div>
  );
}

// Thẻ 1 nhà: tên, dải chấm trạng thái các ngày và số ngày chưa đánh giá
function HouseCard({ house, dates, canRate, isSelected, onPick }: { house: HouseEntry; dates: string[]; canRate: boolean; isSelected: boolean; onPick: () => void }): JSX.Element {
  const { t, num } = useTranslation(healthDict);
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onPick}
      className={cn(
        'flex w-full flex-col gap-2 rounded-2xl border p-4 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal',
        isSelected ? 'border-charcoal bg-white shadow-card' : 'border-warmGray/15 hover:bg-warmGray/5',
      )}
    >
      <span title={house.name} className="truncate text-sm font-semibold text-charcoal">{house.name}</span>
      <span aria-hidden="true" className="flex flex-wrap gap-1">
        {dates.map(dateValue => {
          const day = house.byDate.get(dateValue);
          return <span key={dateValue} className={cn('h-2.5 w-2.5 rounded-sm', day ? STATUS_STYLE[day.current_status].className : 'border border-dashed border-warmGray/40')} />;
        })}
      </span>
      {canRate && (
        <span className={cn('text-small', house.pendingCount > 0 ? 'font-semibold text-climateOrange' : 'text-warmGray')}>
          {house.pendingCount > 0 ? t('board.pending', { n: num(house.pendingCount) }) : t('board.allRated')}
        </span>
      )}
    </button>
  );
}

// 1 ô ngày: thứ, ngày trong tháng và biểu tượng trạng thái; chấm cam = chưa đánh giá; ngày chưa có trạng thái là ô nét đứt
function DayCell({ dateValue, day, isSelected, onPick }: { dateValue: string; day?: HouseHealthDay; isSelected: boolean; onPick: (day: HouseHealthDay) => void }): JSX.Element {
  const { t, lang, date } = useTranslation(healthDict);
  const weekday = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${dateValue}T00:00:00Z`));
  const body = (
    <>
      <span className="text-[10px] font-semibold leading-none opacity-80">{weekday}</span>
      <span className="text-base font-extrabold leading-none tabular-nums">{dateValue.slice(8)}</span>
    </>
  );

  if (!day) {
    return (
      <span title={`${date(dateValue)} · ${t('board.noRecord')}`} className="flex h-14 w-12 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-warmGray/30 text-warmGray/70">
        {body}
      </span>
    );
  }

  const { className, Glyph } = STATUS_STYLE[day.current_status];
  const isPending = day.my_rating_state === 'PENDING';
  const label = `${date(dateValue)} · ${t(`status.${day.current_status}`)}${isPending ? ` · ${t('ratingState.PENDING')}` : ''}`;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={isSelected}
      onClick={() => onPick(day)}
      className={cn(
        'relative flex h-14 w-12 flex-col items-center justify-center gap-0.5 rounded-xl transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal',
        className,
        isSelected && 'ring-2 ring-charcoal ring-offset-2',
      )}
    >
      {body}
      <Glyph size={11} weight="bold" aria-hidden />
      {isPending && <span aria-hidden="true" className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-climateOrange ring-2 ring-white" />}
    </button>
  );
}

// Ngày đang chọn: ngày, trạng thái và việc cần làm; dưới là 4 thẻ nguồn, mỗi thẻ kèm lý do của nguồn đó
function SelectedDay({ day, canRate, onRate, onView }: { day: HouseHealthDay; canRate: boolean; onRate: (day: HouseHealthDay) => void; onView: (day: HouseHealthDay) => void }): JSX.Element {
  const { t, lang, date, dateTime, exact } = useTranslation(healthDict);
  const format = (value: number) => exact(value, 1);
  const isPending = canRate && day.my_rating_state === 'PENDING';
  const isNear = isPending && isRatingDeadlineNear(day.rating_deadline);
  const weekday = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${day.date}T00:00:00Z`));
  const generalReasons = day.current_reasons.filter(reason => !reason.source);

  // Lý do trong thẻ nguồn: bỏ tiền tố "Tên nguồn: " vì tiêu đề thẻ đã có
  const reasonInCard = (reason: HealthReason, source: HealthSource): string => {
    const text = formatHealthReason(reason, t, format);
    const prefix = `${t(`source.${source}`)}: `;
    if (!text.startsWith(prefix)) return text;
    const rest = text.slice(prefix.length);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  };

  return (
    <div className="flex flex-col gap-4 border-t border-warmGray/15 pt-5" aria-live="polite">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-h3 text-charcoal">{date(day.date)}</h4>
            <span className="text-small capitalize text-warmGray">{weekday}</span>
            <HealthStatusBadge status={day.current_status} />
          </div>
          <p className="text-small text-warmGray">{t(`systemHint.${day.current_status}`)}</p>
        </div>

        {isPending ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className={cn('inline-flex items-center gap-1.5 text-small', isNear ? 'font-semibold text-climateOrange' : 'text-warmGray')}>
              <ClockIcon size={14} aria-hidden />
              {t('cell.deadline', { date: date(lastRatingDay(day.rating_deadline)) })}
            </span>
            <Button size="sm" onClick={() => onRate(day)}>{t('board.openRate')}</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {canRate && day.my_rating_state && <span className="text-small text-warmGray">{t(`ratingState.${day.my_rating_state}`)}</span>}
            <Button size="sm" variant="secondary" onClick={() => onView(day)}>{t('action.view')}</Button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SOURCES.map(source => {
          const indicator = day.indicators?.[source];
          const value = indicator?.value;
          const reasons = day.current_reasons.filter(reason => reason.source === source);
          return (
            <div key={source} className={cn('flex flex-col gap-1.5 rounded-xl border p-4', CARD_TONE[indicator?.level ?? 'none'])}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-small font-semibold text-graphite">{t(`source.${source}`)}</span>
                <Badge tone={indicator?.level ? LEVEL_TONE[indicator.level] : 'neutral'} className="whitespace-nowrap">
                  {indicator?.level ? t(`level.${indicator.level}`) : t('level.notAssessed')}
                </Badge>
              </div>
              <span className="text-2xl font-extrabold leading-tight text-charcoal tabular-nums">
                {value === null || value === undefined ? NO_VALUE : t(`unit.${source}`, { value: format(value) })}
              </span>
              <span className="text-small leading-snug text-warmGray">{t(`unitHint.${source}`)}</span>
              {reasons.length > 0 && (
                <ul className="mt-1 flex flex-col gap-1 border-t border-warmGray/15 pt-2 text-small text-charcoal">
                  {reasons.map((reason, index) => <li key={`${reason.code}-${index}`}>{reasonInCard(reason, source)}</li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {/* Lý do chung của ngày (mưa, thời tiết, mọi chỉ số bình thường) */}
      {generalReasons.length > 0 && (
        <ul className="flex flex-col gap-1 border-l-2 border-warmGray/30 pl-3 text-sm text-charcoal" aria-label={t('board.otherReasons')}>
          {generalReasons.map((reason, index) => <li key={`${reason.code}-${index}`}>{formatHealthReason(reason, t, format)}</li>)}
        </ul>
      )}

      <p className="text-small text-warmGray">{t('detail.computedAt', { time: dateTime(day.computed_at) })} · {t('detail.disclaimer')}</p>
    </div>
  );
}
