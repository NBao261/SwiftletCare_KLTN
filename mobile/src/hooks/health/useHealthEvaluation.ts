import { useQuery } from '@tanstack/react-query'
import { healthReportApi } from '@/services/api/healthReport.api'

// Độ khớp giữa trạng thái hệ thống và người chấm của một nhà (ANALYTICS-FR-014, NFR-14); from…to là YYYY-MM-DD giờ VN. Khoá bắt đầu
// bằng 'health-disagreements' như danh sách ngày lệch nên chấm ngày xong cả hai cùng tải lại
export function useHealthEvaluation(houseId: string | undefined, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ['health-disagreements', 'evaluation', houseId, from, to],
    queryFn: () => healthReportApi.getEvaluation(houseId ?? '', from, to).then(response => response.data.data),
    enabled: enabled && Boolean(houseId),
  })
}
