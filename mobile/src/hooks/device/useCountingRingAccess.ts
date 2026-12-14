import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

export interface CountingRingAccess {
  // Thấy nút và mở được màn vòng đếm: chủ trại, chuyên gia; kỹ thuật viên không (Report 3 4.7.0 §2.4)
  canView: boolean
  // Vẽ, chỉnh, lưu vòng (VISION-FR-018, BR-22): chỉ chuyên gia (Report 3 4.10.0)
  canDraw: boolean
  // Chuyên gia mở màn vòng đếm ở chế độ xem, bấm "Sửa vòng đếm" mới chỉnh (user, 09/12/2026); chủ trại chỉnh được ngay
  startsInViewMode: boolean
}

// Quyền xem và chỉnh vòng đếm cho camera của một nhà; farm lấy từ danh sách nhà vì camera không kèm farm
export function useCountingRingAccess(houseId: string | null): CountingRingAccess {
  const user = useAuthStore(state => state.user)
  const { houses } = useAllHouses()
  const farmId = houses.find(house => house._id === houseId)?.farm_id ?? ''
  const farmHasExpert = useFarmHasExpert(farmId)

  return {
    canView: canPerform(user, 'viewCountingRing'),
    canDraw: canPerform(user, 'drawCountingRing', { farmHasExpert }),
    startsInViewMode: canPerform(user, 'editCountingRingAfterTap'),
  }
}
