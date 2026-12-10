import { Redirect, useLocalSearchParams } from 'expo-router'
import { InstallationPlanScreen } from '@/components/installation/InstallationPlanScreen'
import { TechnicianInstallationScreen } from '@/components/installation/TechnicianInstallationScreen'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

// Trang Kế hoạch lắp đặt của một nhà (FARM-FR-016…021): chủ trại mở từ tab Việc & cảnh báo của màn nhà và từ Cài đặt nhà, tab Nhà;
// kỹ thuật viên mở từ tab Việc của màn nhà được giao, màn riêng chỉ nhận máy và báo thiếu hay hỏng. create=1 (nút "Lập kế hoạch"):
// nhà chưa có kế hoạch đang mở thì mở sẵn form lập kế hoạch, không bắt bấm thêm một lần
export default function InstallationPlanRoute() {
  const user = useAuthStore(state => state.user)
  const { houseId, create } = useLocalSearchParams<{ houseId: string; create?: string }>()
  if (!houseId) return <Redirect href="/(tabs)/home" />
  if (canPerform(user, 'viewTechnicianWork') && canPerform(user, 'receiveInstallation')) {
    return <TechnicianInstallationScreen houseId={houseId} />
  }
  if (!canPerform(user, 'manageInstallationPlan')) return <Redirect href="/(tabs)/home" />
  return <InstallationPlanScreen houseId={houseId} startsWithForm={create === '1'} />
}
