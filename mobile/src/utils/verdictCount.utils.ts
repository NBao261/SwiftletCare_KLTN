// Số cảnh báo suy luận chờ kiểm chứng của một farm kèm việc farm có Domain Expert còn hoạt động hay không
export interface FarmVerdictCount {
  hasExpert: boolean
  count: number
}

export interface VerdictCountSplit {
  // Farm chưa có chuyên gia: chủ trại kết luận (BR-22)
  mine: number
  // Farm có chuyên gia: chuyên gia kết luận, chủ trại chỉ nhắc
  expert: number
  total: number
}

// Chia số chờ kiểm chứng của các farm theo người kết luận — ô "Kiểm chứng cảnh báo" ở Trang chủ chủ trại (user, 05/12/2026)
export function splitVerdictCounts(farms: readonly FarmVerdictCount[]): VerdictCountSplit {
  let mine = 0
  let expert = 0
  for (const farm of farms) {
    if (farm.hasExpert) expert += farm.count
    else mine += farm.count
  }
  return { mine, expert, total: mine + expert }
}
