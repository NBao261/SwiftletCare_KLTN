import { useMutation, useQueryClient } from '@tanstack/react-query'
import { maintenanceApi } from '@/services/api/maintenance.api'

// Chuyên gia góp ý một kế hoạch bảo trì (Report 3 §2.4): xong thì đọc lại các danh sách kế hoạch
export function useCommentMaintenancePlan() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ planId, text }: { planId: string; text: string }) =>
      maintenanceApi.addComment(planId, text).then(response => response.data.data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['maintenance'] }),
  })
}
