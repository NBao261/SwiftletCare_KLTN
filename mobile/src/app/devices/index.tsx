import { DevicesScreen } from '@/components/device/DevicesScreen'
import { ExpertDevicesScreen } from '@/components/device/ExpertDevicesScreen'
import { TechnicianDevicesScreen } from '@/components/device/TechnicianDevicesScreen'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

/** Thiết bị (FARM-FR-005, 006, 008, 015; G-36): mọi bộ điều khiển và camera của các nhà người dùng được xem, còn kết nối hay lỗi, như
 * trang Thiết bị của web. Mỗi role một màn: chuyên gia chỉ xem, kỹ thuật viên các nhà được giao, chủ trại mọi nhà. Tham số houseId,
 * tab (all | attention | ONLINE | PENDING), deviceId (mở sẵn sheet của thiết bị đó, ví dụ từ thông báo thao tác thiết bị) */
export default function DevicesRoute() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <ExpertDevicesScreen />
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianDevicesScreen />
  return <DevicesScreen />
}
