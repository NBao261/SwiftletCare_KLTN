import { useMutation, useQueryClient } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'
import type { RosterShift } from '@/types'

export interface UpdateHouseRosterInput {
  farmId: string
  houseId: string
  shifts: RosterShift[]
}

// Đặt lại cả lịch trực của nhà (AUTH-FR-014); lịch nằm trong House nên xong thì tải lại nhà của farm
export function useUpdateHouseRoster() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ houseId, shifts }: UpdateHouseRosterInput) =>
      farmApi.updateRoster(houseId, shifts).then(response => response.data.data),
    onSuccess: (_data, { farmId }) => queryClient.invalidateQueries({ queryKey: ['houses', farmId] }),
  })
}
