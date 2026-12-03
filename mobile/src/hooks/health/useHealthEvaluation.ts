import { useQuery } from '@tanstack/react-query'
import { healthReportApi, type HealthScope } from '@/services/api/healthReport.api'

// Độ khớp giữa hệ thống và người chấm (ANALYTICS-FR-014, NFR-14) của một nhà hoặc cả farm trong from…to (YYYY-MM-DD giờ Việt
// Nam): số lượt chấm, tỷ lệ khớp, kappa, AC1, tỷ lệ báo nhầm theo nguồn — dải số đầu tab Ngày lệch, như web
export function useHealthEvaluation(scope: HealthScope, from: string, to: string) {
  return useQuery({
    queryKey: ['health-evaluation', scope, from, to],
    queryFn: () => healthReportApi.getEvaluation(scope, from, to).then(response => response.data.data),
  })
}
