import { useQueries } from '@tanstack/react-query'
import { useFarms } from '@/hooks/farm/useFarms'
import { harvestApi } from '@/services/api/harvest.api'
import type { HarvestBatch } from '@/types'

// Lô thu hoạch kỹ thuật viên ghi (DRAFT) đang chờ chủ trại xác nhận ở mọi farm (HARVEST-FR-006) — ô "Lần thu chờ xác nhận" ở Trang
// chủ chủ trại. Cùng key với useFarmHarvests nên màn Thu hoạch dùng lại cache
export function useDraftHarvests(enabled: boolean) {
  const farmsQuery = useFarms()
  const farmIds = (farmsQuery.data?.data ?? []).map(farm => farm._id)

  return useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['harvests', farmId],
      queryFn: () => harvestApi.list({ farmId }).then(response => response.data),
      enabled,
    })),
    combine: (results): { drafts: HarvestBatch[]; isLoading: boolean; isError: boolean } => ({
      drafts: results.flatMap(result => (result.data?.data ?? []).filter(batch => batch.status === 'DRAFT')),
      isLoading: farmsQuery.isLoading || results.some(result => result.isLoading),
      isError: farmsQuery.isError || results.some(result => result.isError),
    }),
  })
}
