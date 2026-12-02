import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'
import type { WorkOrderActor } from '@/utils/workOrder.utils'

// Người xem phiếu, như web: chủ trại mọi thao tác, kỹ thuật viên bắt đầu và báo xong phiếu của nhà được giao, chuyên gia chỉ đọc
export function useWorkOrderActor(): WorkOrderActor {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'decideWorkOrder')) return 'owner'
  if (canPerform(user, 'workOnWorkOrder')) return 'technician'
  return 'reader'
}
