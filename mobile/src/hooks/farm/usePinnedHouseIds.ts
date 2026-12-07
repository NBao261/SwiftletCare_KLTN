import { useQuery } from '@tanstack/react-query'
import { farmApi } from '@/services/api/farm.api'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

export const PINNED_HOUSES_QUERY_KEY = ['pinned-houses'] as const

// Chưa tải xong hoặc vai trò không ghim được: mảng rỗng dùng chung, để các danh sách sắp theo ghim không dựng lại vô ích
const NO_PINNED_HOUSES: readonly string[] = Object.freeze([])

// Nhà người dùng đã ghim (★), lưu theo tài khoản ở backend nên chung web và mobile (GET /farms/houses/pinned); các danh sách nhà đưa
// những nhà này lên đầu
export function usePinnedHouseIds(): readonly string[] {
  const user = useAuthStore(state => state.user)
  const query = useQuery({
    queryKey: PINNED_HOUSES_QUERY_KEY,
    queryFn: () => farmApi.listPinnedHouses().then(response => response.data.data),
    enabled: canPerform(user, 'pinHouse'),
  })
  return query.data?.house_ids ?? NO_PINNED_HOUSES
}
