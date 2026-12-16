import { Redirect, useLocalSearchParams } from 'expo-router'
import { TechnicianAnalyticsScreen } from '@/components/analytics/TechnicianAnalyticsScreen'
import type { AnalyticsParams } from '@/hooks/analytics/useAnalyticsScope'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

/** Phân tích của một nhà mở từ màn nhà, cho kỹ thuật viên (không có tab Phân tích, 13/12/2026). Tham số như tab Phân tích: houseId,
 * zoneId, tab (mục, ví dụ birds), metric. Chủ trại và chuyên gia có tab Phân tích nên link này mở tab đó với cùng tham số */
export default function HouseAnalyticsRoute() {
  const user = useAuthStore(state => state.user)
  const { houseId, zoneId, tab, metric } = useLocalSearchParams<AnalyticsParams & Record<string, string>>()
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianAnalyticsScreen />
  return <Redirect href={{ pathname: '/(tabs)/analytics', params: { houseId, zoneId, tab, metric } }} />
}
