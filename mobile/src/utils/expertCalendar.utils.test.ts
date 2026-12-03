import { describe, expect, it } from '@jest/globals'
import type { CountingScheduleView, MaintenancePlan } from '@/types'
import {
  CALENDAR_MIN_DAYS,
  CALENDAR_PAST_DAYS,
  addDays,
  buildExpertCalendar,
  findLateDatesBefore,
  findNextEventDate,
  getMaintenanceEvents,
  getNextMonthDay,
  getWeekdayIndex,
} from '@/utils/expertCalendar.utils'

const TODAY = '2026-12-02'
const windows = { morning: { start: '05:00', end: '06:30' }, evening: { start: '17:00', end: '18:30' } }

const plan = (overrides: Partial<MaintenancePlan>): MaintenancePlan => ({
  _id: 'p1',
  farm_id: 'f1',
  house_id: 'h1',
  equipment: 'SENSOR',
  basis: 'CALENDAR',
  interval: 30,
  checklist_template: ['Lau cảm biến'],
  state: 'SCHEDULED',
  next_due_at: null,
  source: 'Nhà sản xuất',
  ...overrides,
})

const schedule = (overrides: Partial<CountingScheduleView['schedule']>): CountingScheduleView =>
  ({
    house_id: 'h2',
    schedule: { profiles: [], temporary: [], ...overrides },
  }) as unknown as CountingScheduleView

describe('expertCalendar.utils', () => {
  it('hạn bảo trì lấy ngày giờ Việt Nam: 17:00 UTC là ngày hôm sau', () => {
    const events = getMaintenanceEvents([plan({ next_due_at: '2026-12-06T17:00:00.000Z' })], TODAY)
    expect(events.map(event => event.date)).toEqual(['2026-12-07'])
  })

  it('quá hạn nằm ở ngày bắt đầu quá hạn; đến hạn không biết ngày thì hôm nay; đã xoá, theo giờ chạy chưa đến hạn thì không', () => {
    const events = getMaintenanceEvents(
      [
        plan({ _id: 'late', state: 'OVERDUE', due_since: '2026-11-20T00:00:00.000Z' }),
        plan({ _id: 'due', state: 'DUE', basis: 'RUN_HOURS', equipment: 'PUMP' }),
        plan({ _id: 'retired', state: 'RETIRED', next_due_at: '2026-12-10T00:00:00.000Z' }),
        plan({ _id: 'hours', basis: 'RUN_HOURS', equipment: 'PUMP' }),
      ],
      TODAY,
    )
    expect(events.map(event => [event.key, event.date])).toEqual([
      ['maintenance-late', '2026-11-20'],
      ['maintenance-due', TODAY],
    ])
    expect(events.every(event => event.kind === 'maintenance' && event.isLate)).toBe(true)
  })

  it('hồ sơ theo mùa: lần tới của MM-DD, đã qua trong năm thì sang năm sau', () => {
    expect(getNextMonthDay('12-15', TODAY)).toBe('2026-12-15')
    expect(getNextMonthDay('12-02', TODAY)).toBe('2026-12-02')
    expect(getNextMonthDay('09-01', TODAY)).toBe('2027-09-01')
  })

  it('không có việc thì hàng ô ngày lùi 7 ngày và tới đủ 14 ngày kể cả hôm nay', () => {
    const calendar = buildExpertCalendar([], [], TODAY)
    expect(calendar.days).toHaveLength(CALENDAR_PAST_DAYS + CALENDAR_MIN_DAYS)
    expect(calendar.days[0]).toBe(addDays(TODAY, -CALENDAR_PAST_DAYS))
    expect(calendar.days.at(-1)).toBe(addDays(TODAY, CALENDAR_MIN_DAYS - 1))
    expect(findNextEventDate(calendar, TODAY)).toBeNull()
  })

  it('kéo tới việc xa nhất; khung tạm mỗi ngày một việc, cả những ngày đã qua trong hàng ô', () => {
    const calendar = buildExpertCalendar(
      [plan({ next_due_at: '2027-01-20T02:00:00.000Z' })],
      [schedule({ temporary: [{ from: '2026-11-30', to: '2026-12-04', ...windows }] })],
      TODAY,
    )
    expect(calendar.days.at(-1)).toBe('2027-01-20')
    expect(calendar.eventsByDate.get('2026-11-30')?.[0]?.kind).toBe('counting_temporary')
    expect(['2026-12-02', '2026-12-03', '2026-12-04'].map(date => calendar.eventsByDate.get(date)?.[0]?.kind)).toEqual([
      'counting_temporary',
      'counting_temporary',
      'counting_temporary',
    ])
    expect(calendar.eventsByDate.get('2026-12-05')).toBeUndefined()
    expect(findNextEventDate(calendar, '2026-12-04')).toBe('2027-01-20')
  })

  it('trong một ngày: bảo trì còn lại từ trước, rồi khung đếm tạm, rồi hồ sơ theo mùa', () => {
    const calendar = buildExpertCalendar(
      [plan({ _id: 'late', state: 'OVERDUE' })],
      [
        schedule({
          temporary: [{ from: TODAY, to: TODAY, ...windows }],
          profiles: [{ name: 'Mùa khô', from: '12-02', to: '03-31', ...windows }],
        }),
      ],
      TODAY,
    )
    expect(calendar.eventsByDate.get(TODAY)?.map(event => event.kind)).toEqual([
      'maintenance',
      'counting_temporary',
      'counting_profile',
    ])
  })

  it('việc quá hạn cũ hơn 7 ngày kéo hàng ô lùi tới ngày đó, và có lối tắt từ hôm nay', () => {
    const calendar = buildExpertCalendar(
      [plan({ _id: 'late', state: 'OVERDUE', due_since: '2026-11-10T03:00:00.000Z' })],
      [],
      TODAY,
    )
    expect(calendar.days[0]).toBe('2026-11-10')
    expect(findLateDatesBefore(calendar, TODAY)).toEqual(['2026-11-10'])
    expect(findLateDatesBefore(calendar, '2026-11-10')).toEqual([])
  })

  it('thứ của ngày: 02/12/2026 là thứ Tư, 06/12/2026 là Chủ nhật', () => {
    expect(getWeekdayIndex('2026-12-02')).toBe(3)
    expect(getWeekdayIndex('2026-12-06')).toBe(0)
  })
})
