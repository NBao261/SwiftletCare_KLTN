import { useMutation } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'
import type { HouseHealthReportKind, HouseHealthReportSummary } from '@/types'

interface FindPeriodReportInput {
  houseId: string
  kind: Exclude<HouseHealthReportKind, 'CUSTOM'>
  start: string
  end: string
}

// Tìm báo cáo ngày / tuần / tháng của một kỳ đã chọn ở popup "Tạo báo cáo" (user, 01/12/2026). Báo cáo các kỳ này do hệ thống tự tạo
// sau khi kỳ kết thúc (BR-33) nên chỉ tìm, không tạo: GET /health-reports lọc loại và khoảng from…to; không có thì null
export function useFindPeriodReport() {
  return useMutation({
    mutationFn: async ({ houseId, kind, start, end }: FindPeriodReportInput): Promise<HouseHealthReportSummary | null> => {
      const response = await healthReportApi.listHouseReports({ houseId, kind, from: start, to: end, page: 1, limit: 10 })
      return response.data.data.find(report => report.period_start === start && report.period_end === end) ?? null
    },
  })
}
