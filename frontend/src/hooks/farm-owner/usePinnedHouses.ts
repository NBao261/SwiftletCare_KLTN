import { useCallback, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { farmApi } from '@/apis/shared/farms.api'
import { useAuthStore } from '@/stores/authStore'
import { useToastStore } from '@/stores/toastStore'
import type { Role } from '@/types'

const PINS_KEY = ['house-pins']
// Administrator không có danh sách nhà để ghim (backend trả 403)
const PIN_ROLES = new Set<Role>(['FARM_OWNER', 'FARM_TECHNICIAN', 'DOMAIN_EXPERT'])

// Nhà yến đã ghim của tài khoản, lưu trên máy chủ để web và mobile thấy cùng danh sách
export function usePinnedHouses() {
  const role = useAuthStore(s => s.user?.role)
  const enabled = role !== undefined && PIN_ROLES.has(role)
  const queryClient = useQueryClient()
  const push = useToastStore(s => s.push)
  const { data } = useQuery({
    queryKey: PINS_KEY,
    queryFn: () => farmApi.listPinnedHouses().then(response => response.data.data.house_ids),
    enabled,
  })
  const ids = useMemo(() => data ?? [], [data])

  const mutation = useMutation({
    mutationKey: PINS_KEY,
    mutationFn: ({ houseId, pin }: { houseId: string; pin: boolean }) =>
      (pin ? farmApi.pinHouse(houseId) : farmApi.unpinHouse(houseId)).then(response => response.data.data.house_ids),
    // Đổi ngôi sao ngay, máy chủ trả danh sách thật thì thay vào; lỗi thì về như cũ
    onMutate: async ({ houseId, pin }) => {
      await queryClient.cancelQueries({ queryKey: PINS_KEY })
      const previous = queryClient.getQueryData<string[]>(PINS_KEY)
      const current = previous ?? []
      queryClient.setQueryData<string[]>(PINS_KEY, pin ? [...current, houseId] : current.filter(id => id !== houseId))
      return { previous }
    },
    onError: (_error, _input, context) => {
      queryClient.setQueryData(PINS_KEY, context?.previous)
      push('Không lưu được ghim nhà yến', 'error')
    },
    // Bấm liên tiếp: chỉ lần cuối ghi danh sách máy chủ, để ngôi sao của lần sau không nháy về
    onSuccess: houseIds => {
      if (queryClient.isMutating({ mutationKey: PINS_KEY }) <= 1) queryClient.setQueryData(PINS_KEY, houseIds)
    },
  })

  const pinned = useMemo(() => new Set(ids), [ids])
  const { mutate } = mutation
  const toggle = useCallback((houseId: string) => {
    if (enabled) mutate({ houseId, pin: !pinned.has(houseId) })
  }, [enabled, mutate, pinned])
  return { pinned, toggle }
}
