import { Redirect } from 'expo-router'
import { TechnicianWorkScreen } from '@/components/work-order/TechnicianWorkScreen'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

// Tab Công việc: chỉ kỹ thuật viên có tab này (ROLE_TABS); role khác mở nhầm đường dẫn thì về Trang chủ
export default function WorkTab() {
  const user = useAuthStore(state => state.user)
  if (!canPerform(user, 'viewTechnicianWork')) return <Redirect href="/(tabs)/home" />
  return <TechnicianWorkScreen />
}
