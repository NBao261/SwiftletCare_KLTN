import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateAlertQueries } from '@/config/queryClient'
import { alertApi } from '@/services/api/alert.api'
import type { AlertVerdictResult } from '@/types'

export interface SetAlertVerdictInput {
  alertId: string
  result: AlertVerdictResult
  note?: string
  // Cần thợ tới nhà: chỉ khi xác nhận đúng, backend mở phiếu công việc
  needsVisit?: boolean
}

// Chuyên gia xác nhận hoặc bác bỏ cảnh báo suy luận (EXPERT-FR-003); xong thì tải lại mọi danh sách cảnh báo, hàng việc chuyên gia
// và phiếu công việc khi vừa yêu cầu thợ tới nhà
export function useSetAlertVerdict() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ alertId, result, note, needsVisit }: SetAlertVerdictInput) =>
      alertApi.setVerdict(alertId, result, note, result === 'CONFIRMED' && needsVisit).then(response => response.data.data),
    onSuccess: (_alert, { needsVisit }) =>
      Promise.all([
        invalidateAlertQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: ['expert-activity'] }),
        needsVisit ? queryClient.invalidateQueries({ queryKey: ['work-orders'] }) : null,
      ]),
  })
}
