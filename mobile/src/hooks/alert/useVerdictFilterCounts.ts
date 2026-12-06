import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import type { AlertType } from '@/types'
import { toVerdictQueryParams, type VerdictFilter, type VerdictListFilter } from '@/utils/alertList.utils'
import { SEVERITY_LEVELS, type SeverityLevel } from '@/utils/severity.utils'

interface VerdictFilterCountsInput {
  // Bộ lọc đang áp của trang kiểm chứng (useVerdictListData)
  filter: VerdictListFilter
  // Tab kết luận đang xem
  verdict: VerdictFilter
  // Các loại có trong danh sách chọn (tab "Tất cả": mọi loại; tab theo kết luận: loại suy luận)
  types: readonly AlertType[]
  // Chỉ đếm khi bảng lọc đang mở
  enabled: boolean
}

// Số cảnh báo của từng lựa chọn Loại cảnh báo và Mức độ trong bảng lọc của chuyên gia (user, 06/12/2026), từ meta.total của server —
// không đếm phần đã tải. Mỗi tiêu chí đếm theo mọi bộ lọc khác đang áp (phạm vi, tab kết luận, tiêu chí còn lại) nhưng bỏ chính nó, để
// số của từng lựa chọn là số dòng sẽ thấy khi chọn lựa chọn đó. Mỗi lựa chọn một request 1 dòng
export function useVerdictFilterCounts({ filter, verdict, types, enabled }: VerdictFilterCountsInput) {
  const countOf = (nextFilter: VerdictListFilter) =>
    alertApi.list(toVerdictQueryParams(nextFilter, verdict, 1, 1)).then(response => response.data.meta?.total ?? 0)

  // Khoá bắt đầu bằng 'alerts', 'counts' để invalidateAlertQueries đánh dấu cũ khi cảnh báo đổi
  const withoutType = { ...filter, type: null }
  const typeQuery = useQuery({
    queryKey: ['alerts', 'counts', 'verdict-types', verdict, withoutType, types.join(',')],
    queryFn: async () => {
      const [all, ...perType] = await Promise.all([countOf(withoutType), ...types.map(type => countOf({ ...withoutType, type }))])
      return { all, byType: new Map(types.map((type, index) => [type, perType[index] ?? 0])) }
    },
    enabled,
  })

  const withoutLevel = { ...filter, level: null }
  const levelQuery = useQuery({
    queryKey: ['alerts', 'counts', 'verdict-levels', verdict, withoutLevel],
    queryFn: async () => {
      const [all, ...perLevel] = await Promise.all([
        countOf(withoutLevel),
        ...SEVERITY_LEVELS.map(level => countOf({ ...withoutLevel, level })),
      ])
      return {
        all,
        byLevel: new Map<SeverityLevel, number>(SEVERITY_LEVELS.map((level, index) => [level, perLevel[index] ?? 0])),
      }
    },
    enabled,
  })

  // undefined: chưa có số (đang tải hoặc lỗi) — lựa chọn hiện không kèm số, không ngầm ghi 0
  return { typeCounts: typeQuery.data, levelCounts: levelQuery.data }
}
