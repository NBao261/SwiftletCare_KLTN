import { Redirect, useLocalSearchParams } from 'expo-router'
import { CameraReplayScreen } from '@/components/camera-replay/CameraReplayScreen'
import { useAuthStore } from '@/stores/authStore'
import type { RecordedSessionName } from '@/types'
import { canPerform } from '@/utils/permission.utils'

const SESSION_NAMES: RecordedSessionName[] = ['MORNING_EXIT', 'EVENING_ENTRY']

// Trang Xem lại phiên đếm (VISION-FR-021): ?houseId&cameraId&date&session&at — mở từ màn nhà (dưới dải đàn chim) và bằng chứng cảnh báo
export default function CameraReplayRoute() {
  const user = useAuthStore(state => state.user)
  const params = useLocalSearchParams<{ houseId: string; cameraId?: string; date?: string; session?: string; at?: string }>()
  if (!canPerform(user, 'viewCameraReplay') || !params.houseId) return <Redirect href="/(tabs)/home" />
  const session = SESSION_NAMES.find(name => name === params.session)
  return (
    <CameraReplayScreen
      houseId={params.houseId}
      cameraId={params.cameraId}
      date={params.date}
      session={session}
      at={params.at}
    />
  )
}
