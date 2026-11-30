import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'
import type { ComparisonSortKey, SortOrder } from '@/types'

const DAY_MS = 24 * 60 * 60 * 1000

// So sánh các nhà của một farm trong kỳ `days` ngày tính tới lúc này (Farm Owner, Domain Expert)
export function useHouseComparison(
  farmId: string | undefined, query: { days: number; sort: ComparisonSortKey; order: SortOrder }, enabled: boolean,
) {
  // Khoảng tính một lần mỗi khi đổi số ngày, để khoá truy vấn không đổi theo từng lần vẽ lại (như web)
  const period = useMemo(() => {
    const to = new Date()
    to.setSeconds(0, 0)
    return { from: new Date(to.getTime() - query.days * DAY_MS).toISOString(), to: to.toISOString() }
  }, [query.days])

  return useQuery({
    queryKey: ['farm-comparison', farmId, query.days, query.sort, query.order],
    queryFn: () =>
      farmApi.getHouseComparison(farmId!, { ...period, sort: query.sort, order: query.order }).then(response => response.data.data),
    enabled: enabled && Boolean(farmId),
    // Đổi cách sắp trong cùng farm thì giữ danh sách cũ trong lúc tải; đổi farm thì chờ tải
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[1] === farmId ? previous : undefined),
  })
}
