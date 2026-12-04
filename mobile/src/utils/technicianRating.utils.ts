import type { HouseHealthDay } from '@/types'

type PendingDay = Pick<HouseHealthDay, '_id' | 'house_id' | 'date'>

// Ngày chờ chấm tiếp theo sau khi kỹ thuật viên chấm xong một ngày (BR-31): ưu tiên cùng nhà, rồi nhà khác; trong mỗi nhóm lấy ngày
// cũ nhất vì ngày đó hết hạn chấm trước. Bỏ qua ngày vừa chấm (danh sách chờ có thể chưa tải lại)
export function pickNextPendingDay<Day extends PendingDay>(
  days: readonly Day[],
  currentDayId: string,
  currentHouseId: string | null,
): Day | null {
  let sameHouse: Day | null = null
  let otherHouse: Day | null = null
  for (const day of days) {
    if (day._id === currentDayId) continue
    if (day.house_id === currentHouseId) {
      if (!sameHouse || day.date < sameHouse.date) sameHouse = day
    } else if (!otherHouse || day.date < otherHouse.date) {
      otherHouse = day
    }
  }
  return sameHouse ?? otherHouse
}

// Số ngày chờ chấm của từng nhà: dòng phụ trong bảng chọn nhà, nhà còn việc lên đầu
export function countPendingDaysByHouse(days: readonly Pick<HouseHealthDay, 'house_id'>[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const day of days) counts.set(day.house_id, (counts.get(day.house_id) ?? 0) + 1)
  return counts
}
