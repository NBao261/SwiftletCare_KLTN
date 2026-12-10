import { useQuery } from '@tanstack/react-query'
import { installationPlanApi } from '@/services/api/installationPlan.api'

// Kế hoạch lắp đặt của mọi nhà (trang đầu): nguồn gợi ý mục checklist thêm khi lập kế hoạch (FARM-FR-016)
export function useRecentInstallationPlans(enabled: boolean) {
  return useQuery({
    queryKey: ['installation-plans', 'recent'],
    queryFn: () => installationPlanApi.listRecent().then(response => response.data.data),
    enabled,
  })
}
