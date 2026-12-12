import { StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/stores/authStore'
import type { SessionRecordingLink } from '@/types'
import { t } from '@/utils/i18n.utils'
import { canPerform } from '@/utils/permission.utils'

interface SessionReplayButtonProps {
  recording: SessionRecordingLink
  // Tỉ lệ về tổ giảm: mở phiên chiều từ đầu khung thay vì đúng lúc cảnh báo
  isLowReturn: boolean
}

// Mở trang Xem lại đúng nhà, camera, phiên và lúc cảnh báo (VISION-FR-021); dùng chung cho bằng chứng cảnh báo của mọi role
export function SessionReplayButton({ recording, isLowReturn }: SessionReplayButtonProps) {
  const user = useAuthStore(state => state.user)
  if (!canPerform(user, 'viewCameraReplay')) return null
  return (
    <Button
      variant="outline"
      size="sm"
      style={styles.button}
      label={isLowReturn ? t('Xem lại video phiên chiều') : t('Xem lại video lúc cảnh báo')}
      onPress={() =>
        router.push({
          pathname: '/camera-replay',
          params: {
            houseId: recording.house_id,
            cameraId: recording.camera_node_id,
            date: recording.date,
            session: recording.session,
            at: recording.at,
          },
        })
      }
    />
  )
}

const styles = StyleSheet.create({
  button: { alignSelf: 'flex-start' },
})
