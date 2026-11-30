import { useQueries } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'
import type { HealthDisagreementDay, HouseHealthReportSummary } from '@/types'
import { MAX_PAGE_LIMIT, fetchAllPages } from '@/utils/pagination.utils'

// Báo cáo chờ kết luận và ngày lệch của mọi farm (chip "Tất cả trang trại" ở Trang chủ chuyên gia): mỗi farm tải đủ mọi trang báo cáo
// theo meta.total (ngày lệch không phân trang), gộp chung
// một danh sách mới nhất trước. Khoá bắt đầu bằng 'health-reports' / 'health-disagreements' như danh sách một farm nên viết kết luận,
// chấm ngày xong đều tải lại
export function useFarmsPendingWork(farmIds: string[], from: string, to: string, enabled: boolean) {
  const reportQueries = useQueries({
    queries: farmIds.map(farmId => ({
      queryKey: ['health-reports', 'farm-pending', farmId, 'combined'],
      queryFn: () =>
        fetchAllPages(page =>
          healthReportApi
            .listFarmPendingReports(farmId, page, MAX_PAGE_LIMIT)
            .then(response => ({ items: response.data.data, total: response.data.meta?.total ?? 0 })),
        ),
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
