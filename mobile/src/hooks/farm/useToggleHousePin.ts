import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PINNED_HOUSES_QUERY_KEY } from '@/hooks/farm/usePinnedHouseIds'
import { farmApi } from '@/services/api/farm.api'
import type { PinnedHouses } from '@/types'

export interface ToggleHousePinInput {
  houseId: string
  // Nhà đang được ghim thì lệnh này bỏ ghim, chưa thì ghim
  isPinned: boolean
}

// Ghim / bỏ ghim một nhà (PUT / DELETE /farms/houses/{houseId}/pin): đổi ngay trên màn rồi lấy danh sách backend trả; lỗi thì trả
// lại như trước
export function useToggleHousePin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ houseId, isPinned }: ToggleHousePinInput) =>
      (isPinned ? farmApi.unpinHouse(houseId) : farmApi.pinHouse(houseId)).then(response => response.data.data),
    onMutate: async ({ houseId, isPinned }) => {
      await queryClient.cancelQueries({ queryKey: PINNED_HOUSES_QUERY_KEY })
      const previous = queryClient.getQueryData<PinnedHouses>(PINNED_HOUSES_QUERY_KEY)
      const others = (previous?.house_ids ?? []).filter(id => id !== houseId)
      queryClient.setQueryData<PinnedHouses>(PINNED_HOUSES_QUERY_KEY, { house_ids: isPinned ? others : [...others, houseId] })
      return { previous }
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(PINNED_HOUSES_QUERY_KEY, context.previous)
    },
    onSuccess: pinned => queryClient.setQueryData(PINNED_HOUSES_QUERY_KEY, pinned),
  })
}
