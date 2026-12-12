import { useMutation, useQueryClient } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'

export interface SetHouseTechnicianInput {
  houseId: string
  userId: string
  // false = bỏ giao khỏi nhà
  isAssigned: boolean
  isPrimary: boolean
}

// Giao, bỏ giao kỹ thuật viên hoặc đổi thợ chính của nhà (AUTH-FR-013); xong thì tải lại nhà của farm (danh sách giao và lịch
// trực nằm trong House) và phiếu công việc (bỏ giao thì phiếu đang mở chuyển cho chủ trại)
export function useSetHouseTechnician() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ houseId, userId, isAssigned, isPrimary }: SetHouseTechnicianInput) =>
      (isAssigned ? farmApi.setHouseTechnician(houseId, userId, isPrimary) : farmApi.removeHouseTechnician(houseId, userId)).then(
        response => response.data.data,
      ),
    onSuccess: house =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['houses', house.farm_id] }),
        queryClient.invalidateQueries({ queryKey: ['work-orders'] }),
      ]),
  })
}
