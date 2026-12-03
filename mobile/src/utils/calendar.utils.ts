// Lịch tháng cho ô chọn ngày (components/ui/date-field): ngày dạng 'YYYY-MM-DD', tuần bắt đầu thứ Hai như lịch Việt Nam

export interface CalendarMonth {
  year: number
  // 1–12
  month: number
}

const pad = (value: number) => String(value).padStart(2, '0')

export function toDateString(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function getMonthOf(date: string): CalendarMonth {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) }
}

export function shiftMonth({ year, month }: CalendarMonth, offset: number): CalendarMonth {
  const index = year * 12 + (month - 1) + offset
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

// Số ngày của một tháng
export function getDaysInMonth({ year, month }: CalendarMonth): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

// Các tuần của tháng, mỗi tuần 7 ô từ thứ Hai tới Chủ nhật; ô ngoài tháng là null
export function getMonthGrid(calendarMonth: CalendarMonth): (string | null)[][] {
  const { year, month } = calendarMonth
  // getUTCDay: 0 = Chủ nhật; đổi sang 0 = thứ Hai
  const leadingBlanks = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  const cells: (string | null)[] = Array.from({ length: leadingBlanks }, () => null)
  for (let day = 1; day <= getDaysInMonth(calendarMonth); day += 1) cells.push(toDateString(year, month, day))
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let start = 0; start < cells.length; start += 7) weeks.push(cells.slice(start, start + 7))
  return weeks
}

// Ngày nằm trong khoảng cho phép (hai đầu tính cả); không truyền đầu nào thì đầu đó không giới hạn
export function isDateInRange(date: string, minDate?: string, maxDate?: string): boolean {
  return (!minDate || date >= minDate) && (!maxDate || date <= maxDate)
}

// Tháng có ít nhất một ngày chọn được
export function isMonthSelectable(calendarMonth: CalendarMonth, minDate?: string, maxDate?: string): boolean {
  const first = toDateString(calendarMonth.year, calendarMonth.month, 1)
  const last = toDateString(calendarMonth.year, calendarMonth.month, getDaysInMonth(calendarMonth))
  return (!maxDate || first <= maxDate) && (!minDate || last >= minDate)
}
