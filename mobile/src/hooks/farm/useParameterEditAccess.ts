import { useFarmHasExpert } from '@/hooks/farm/useFarmHasExpert'
import { useAuthStore } from '@/stores/authStore'
import { canPerform, type PermissionAction } from '@/utils/permission.utils'
import { getExpertOwnedNote } from '@/utils/settingsSection.utils'

export interface ParameterEditAccess {
  // Người xem sửa được mục này: chỉ chuyên gia, ở mọi farm (BR-22, Report 3 4.10.0)
  canEdit: boolean
  // Chủ trại: dòng chỉ xem thay cho các nút (getExpertOwnedNote, có hay chưa có chuyên gia); còn lại null
  lockedNote: string | null
}

// Quyền sửa một mục tham số của farm theo BR-22: farm có chuyên gia thì chủ trại chỉ xem, đang tải thì chưa mở nút sửa
export function useParameterEditAccess(action: PermissionAction, farmId: string): ParameterEditAccess {
  const user = useAuthStore(state => state.user)
  const hasExpert = useFarmHasExpert(farmId)
  return {
    canEdit: canPerform(user, action, { farmHasExpert: hasExpert }),
    lockedNote: getExpertOwnedNote(user?.role, hasExpert),
  }
}
