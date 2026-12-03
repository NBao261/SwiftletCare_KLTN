import { Redirect } from 'expo-router'
import { TechnicianAnalyticsScreen } from '@/components/analytics/TechnicianAnalyticsScreen'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

// Phân tích của kỹ thuật viên, ngoài các tab (kỹ thuật viên không có tab Phân tích, M-15); role khác dùng tab Phân tích
export default function HouseAnalyticsRoute() {
  const user = useAuthStore(state => state.user)
  if (!canPerform(user, 'viewTechnicianWork')) return <Redirect href="/(tabs)/analytics" />
  return <TechnicianAnalyticsScreen />
}
