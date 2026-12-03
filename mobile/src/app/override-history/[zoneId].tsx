import { useLocalSearchParams } from 'expo-router'
import { OverrideHistoryScreen } from '@/components/analytics/OverrideHistoryScreen'

// Trang Lịch sử điều khiển tay của một tầng (ENV-FR-019), mở từ "Xem tất cả" ở tab Lịch sử màn nhà kỹ thuật viên
export default function OverrideHistoryRoute() {
  const { zoneId, zoneName } = useLocalSearchParams<{ zoneId: string; zoneName?: string }>()
  return <OverrideHistoryScreen zoneId={zoneId} zoneName={zoneName} />
}
