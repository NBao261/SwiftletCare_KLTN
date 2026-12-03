import type { CountingDayWindows, CountingScheduleView, MaintenancePlan } from '@/types'
import { getVietnamDate } from '@/utils/date.utils'

// Lịch ở Trang chủ chuyên gia (user, 02/12/2026): chỉ những ngày backend đã có trong dữ liệu — hạn bảo trì (OPS-FR-005) và lịch đếm
// của nhà (khung tạm, ngày bắt đầu hồ sơ theo mùa — VISION-FR-019). Ngày dạng 'YYYY-MM-DD' theo giờ Việt Nam

// Hàng ô ngày dài ít nhất chừng này ngày kể cả hôm nay, để lịch không còn một hai ô khi chưa có việc nào xa
export const CALENDAR_MIN_DAYS = 14
// Lùi về trước hôm nay ít nhất chừng này ngày (user, 03/12/2026: xem lại ngày đã qua còn việc chưa xong); việc quá hạn cũ hơn thì lùi
// tới ngày của nó — lựa chọn giao diện, không có nguồn trong Report 3
export const CALENDAR_PAST_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

export type CalendarEvent =
  | {
      kind: 'maintenance'
      key: string
      date: string
      houseId: string
      plan: MaintenancePlan
      // Kế hoạch đang đến hạn hoặc quá hạn (DUE / OVERDUE): việc chưa xong, hiện ở ngày đến hạn (có thể đã qua)
      isLate: boolean
    }
  | { kind: 'counting_temporary'; key: string; date: string; houseId: string; windows: CountingDayWindows }
  | { kind: 'counting_profile'; key: string; date: string; houseId: string; profileName: string; windows: CountingDayWindows }

// Ngày cách một ngày cho trước một số ngày (âm là lùi)
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

// Số ngày từ ngày đầu tới ngày sau (cùng ngày là 0)
export function countDaysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

// Lần tới (từ hôm nay trở đi) của một ngày trong năm 'MM-DD'; 29/02 năm không nhuận thì Date tự sang 01/03
export function getNextMonthDay(monthDay: string, today: string): string {
  const [month, day] = monthDay.split('-').map(Number)
  const year = Number(today.slice(0, 4))
  const toValidDate = (targetYear: number) => new Date(Date.UTC(targetYear, month - 1, day)).toISOString().slice(0, 10)
  const thisYear = toValidDate(year)
  return thisYear >= today ? thisYear : toValidDate(year + 1)
}

// Ngày đến hạn của kế hoạch chưa xong: quá hạn thì ngày bắt đầu quá hạn (due_since), không thì ngày hạn đã qua; không biết ngày (theo
// giờ chạy, số lần đóng cắt) hay ngày hạn còn ở sau thì hôm nay
function getLateDate(plan: MaintenancePlan, today: string): string {
  const since = plan.due_since ?? plan.next_due_at
  if (!since) return today
  const date = getVietnamDate(Date.parse(since))
  return date < today ? date : today
}

// Kế hoạch bảo trì thành việc trên lịch: đến hạn / quá hạn ở ngày đến hạn (đã qua thì nằm ở ngày cũ đó để chuyên gia lùi lại xem);
// còn lại ở ngày hạn kế tiếp (chỉ kế hoạch theo lịch và hiệu chuẩn có ngày; theo giờ chạy, số lần đóng cắt thì chỉ hiện khi đã đến
// hạn). Kế hoạch đã xoá không hiện
export function getMaintenanceEvents(plans: readonly MaintenancePlan[], today: string): CalendarEvent[] {
  const events: CalendarEvent[] = []
  for (const plan of plans) {
    if (plan.state === 'RETIRED') continue
    const isLate = plan.state === 'DUE' || plan.state === 'OVERDUE'
    let date: string | null = null
    if (isLate) date = getLateDate(plan, today)
    else if (plan.next_due_at) {
      const dueDate = getVietnamDate(Date.parse(plan.next_due_at))
      date = dueDate < today ? today : dueDate
    }
    if (!date) continue
    events.push({ kind: 'maintenance', key: `maintenance-${plan._id}`, date, houseId: plan.house_id, plan, isLate })
  }
  return events
}

// Lịch đếm của một nhà thành việc trên lịch, trong khoảng [firstDate, lastDate]: mỗi ngày của khung tạm, và lần tới (từ hôm nay) của
// ngày bắt đầu mỗi hồ sơ theo mùa (lần tới nằm sau lastDate vẫn trả về, để kéo dài hàng ô ngày tới đó)
export function getCountingEvents(
  view: CountingScheduleView,
  today: string,
  lastDate: string,
  firstDate = today,
): CalendarEvent[] {
  const events: CalendarEvent[] = []
  for (const window of view.schedule.temporary ?? []) {
    const from = window.from < firstDate ? firstDate : window.from
    const to = window.to > lastDate ? lastDate : window.to
    for (let date = from; date <= to; date = addDays(date, 1)) {
      events.push({
        kind: 'counting_temporary',
        key: `temporary-${view.house_id}-${window.from}-${date}`,
        date,
        houseId: view.house_id,
        windows: { morning: window.morning, evening: window.evening },
      })
    }
  }
  for (const profile of view.schedule.profiles ?? []) {
    const date = getNextMonthDay(profile.from, today)
    events.push({
      kind: 'counting_profile',
      key: `profile-${view.house_id}-${profile.name}-${date}`,
      date,
      houseId: view.house_id,
      profileName: profile.name,
      windows: { morning: profile.morning, evening: profile.evening },
    })
  }
  return events
}

// Ngày cuối của hàng ô ngày: ngày xa nhất có việc, ít nhất CALENDAR_MIN_DAYS ngày kể cả hôm nay
export function getCalendarLastDate(eventDates: readonly string[], today: string): string {
  const minimum = addDays(today, CALENDAR_MIN_DAYS - 1)
  return eventDates.reduce((last, date) => (date > last ? date : last), minimum)
}

// Thứ tự trong một ngày: bảo trì còn lại từ trước, bảo trì đến hạn, khung đếm tạm, hồ sơ theo mùa
const KIND_ORDER: Record<CalendarEvent['kind'], number> = { maintenance: 0, counting_temporary: 1, counting_profile: 2 }
const eventRank = (event: CalendarEvent) => KIND_ORDER[event.kind] * 2 + (event.kind === 'maintenance' && event.isLate ? 0 : 1)

export interface ExpertCalendar {
  // Các ngày của hàng ô, từ ngày đầu (trước hôm nay) tới ngày cuối
  days: string[]
  eventsByDate: Map<string, CalendarEvent[]>
}

// Dựng lịch: hàng ô ngày kéo tới việc xa nhất (hạn bảo trì, ngày cuối khung tạm, ngày bắt đầu hồ sơ), rồi gom việc theo ngày
export function buildExpertCalendar(
  plans: readonly MaintenancePlan[],
  schedules: readonly CountingScheduleView[],
  today: string,
): ExpertCalendar {
  const maintenanceEvents = getMaintenanceEvents(plans, today)
  const temporaryEnds = schedules.flatMap(view => (view.schedule.temporary ?? []).map(window => window.to))
  const profileStarts = schedules.flatMap(view =>
    (view.schedule.profiles ?? []).map(profile => getNextMonthDay(profile.from, today)),
  )
  const lastDate = getCalendarLastDate(
    [...maintenanceEvents.map(event => event.date), ...profileStarts, ...temporaryEnds.filter(date => date >= today)],
    today,
  )
  // Ngày đầu: lùi CALENDAR_PAST_DAYS ngày, hoặc tới việc quá hạn cũ nhất
  const firstDate = maintenanceEvents.reduce(
    (first, event) => (event.date < first ? event.date : first),
    addDays(today, -CALENDAR_PAST_DAYS),
  )
  const events = [...maintenanceEvents, ...schedules.flatMap(view => getCountingEvents(view, today, lastDate, firstDate))]
  const eventsByDate = new Map<string, CalendarEvent[]>()
  for (const event of events) {
    const dayEvents = eventsByDate.get(event.date)
    if (dayEvents) dayEvents.push(event)
    else eventsByDate.set(event.date, [event])
  }
  for (const dayEvents of eventsByDate.values()) dayEvents.sort((first, second) => eventRank(first) - eventRank(second))
  const days = Array.from({ length: countDaysBetween(firstDate, lastDate) + 1 }, (_, index) => addDays(firstDate, index))
  return { days, eventsByDate }
}

// Các ngày trước một ngày còn bảo trì chưa xong (đến hạn, quá hạn), cũ trước — lối tắt lùi về việc quá hạn ở lịch hôm nay
export function findLateDatesBefore(calendar: ExpertCalendar, date: string): string[] {
  return calendar.days.filter(
    day => day < date && (calendar.eventsByDate.get(day) ?? []).some(event => event.kind === 'maintenance' && event.isLate),
  )
}

// Ngày gần nhất sau một ngày có việc; không có thì null
export function findNextEventDate(calendar: ExpertCalendar, afterDate: string): string | null {
  return calendar.days.find(date => date > afterDate && (calendar.eventsByDate.get(date)?.length ?? 0) > 0) ?? null
}

// Thứ của một ngày: 0 = Chủ nhật … 6 = thứ Bảy
export function getWeekdayIndex(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}
