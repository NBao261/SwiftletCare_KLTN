import { useQueries } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'
import type { HealthDisagreementDay, HouseHealthReportSummary } from '@/types'

// Mỗi farm tải một trang lớn nhất API cho phép (tối đa 100, api-spec Limit)
const LIST_LIMIT = 100

// Báo cáo chờ kết luận và ngày lệch của mọi farm (chip "Tất cả trang trại" ở Trang chủ chuyên gia): mỗi farm một lần gọi, gộp chung
// một danh sách mới nhất trước. Khoá bắt đầu bằng 'health-reports' / 'health-disagreements' như danh sách một farm nên viết kết luận,
// chấm ngày xong đều tải lại
export function useFarmsPendingWork(farmIds: string[], from: string, to: string, enabled: boolean) {
  const reportQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['health-reports', 'farm-pending', farmId, 'combined'],
      queryFn: () => healthReportApi.listFarmPendingReports(farmId, 1, LIST_LIMIT).then(response => response.data.data),
      enabled,
    })),
  })
  const dayQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['health-disagreements', 'farm', farmId, from, to],
      queryFn: () => healthReportApi.listFarmDisagreements(farmId, from, to).then(response => response.data.data.days),
      enabled,
    })),
  })
  const reports: HouseHealthReportSummary[] = reportQueries
    .flatMap(query => query.data ?? [])
    .sort((first, second) => second.generated_at.localeCompare(first.generated_at))
  const days: HealthDisagreementDay[] = dayQueries
    .flatMap(query => query.data ?? [])
    .sort((first, second) => second.date.localeCompare(first.date))
  return {
    reports,
    days,
    isLoaded: reportQueries.every(query => query.isSuccess) && dayQueries.every(query => query.isSuccess),
  }
}
