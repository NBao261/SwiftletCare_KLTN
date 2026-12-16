import { useMutation } from '@tanstack/react-query'
import type { HealthScope } from '@/services/api/healthReport.api'
import { shareHealthDaysCsv } from '@/services/share/shareHealthDaysCsv'

// Chia sẻ CSV của khoảng ngày đang xem ở danh sách Các ngày (EXPERT-FR-013), như nút tải CSV của web
export function useShareHealthDays() {
  return useMutation({
    mutationFn: ({ from, to, ...scope }: HealthScope & { from: string; to: string }) => shareHealthDaysCsv(scope, from, to),
  })
}
