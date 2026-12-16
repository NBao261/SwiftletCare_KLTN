import { useQuery } from '@tanstack/react-query'
import { harvestApi, type HarvestCycleScope } from '@/services/api/harvest.api'

// Vài lần thu mỗi năm (BR-43) nên một nhà ít chu kỳ; xem cả farm mà dài hơn một trang thì màn ghi rõ số đang hiện
const CYCLE_LIMIT = 30

// Chu kỳ thu của một nhà hoặc mọi nhà của farm, chu kỳ bắt đầu sau đứng trước (HARVEST-FR-007); total là số chu kỳ backend có
export function useHarvestCycles(scope: HarvestCycleScope) {
  return useQuery({
    queryKey: ['harvest-cycles', 'list', scope],
    queryFn: () =>
      harvestApi.listCycles(scope, CYCLE_LIMIT).then(response => ({
        cycles: [...response.data.data].sort((left, right) => right.start_date.localeCompare(left.start_date)),
        total: response.data.meta?.total ?? response.data.data.length,
      })),
  })
}
