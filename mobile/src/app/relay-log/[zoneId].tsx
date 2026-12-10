import { Redirect, useLocalSearchParams } from 'expo-router'
import { RelayLogScreen } from '@/components/relay-log/RelayLogScreen'
import { useAuthStore } from '@/stores/authStore'
import { canPerform } from '@/utils/permission.utils'

// Trang Nhật ký relay của một Zone (ENV-FR-031, ANALYTICS-FR-018, 019), mở từ mục Điều khiển ở Phân tích và phần Relay của màn nhà;
// ?date mở sẵn một ngày (thông báo rà soát đóng cắt)
export default function RelayLogRoute() {
  const user = useAuthStore(state => state.user)
  const { zoneId = '', zoneName, date } = useLocalSearchParams<{ zoneId: string; zoneName?: string; date?: string }>()
  if (!canPerform(user, 'viewRelayLog')) return <Redirect href="/(tabs)/home" />
  return <RelayLogScreen zoneId={zoneId} zoneName={zoneName} initialDate={date} />
}
