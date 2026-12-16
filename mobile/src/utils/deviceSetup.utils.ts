import type { CameraStatus, DeviceStatus } from '@/types'
import { getCameraStatusLabel } from '@/utils/label.utils'
import { isCameraStatusProblem } from '@/utils/cameraSource.utils'
import { t } from '@/utils/i18n.utils'

// Camera đã kết nối mà quá 15 phút chưa có hình thì nhắc kiểm tra, cùng mốc với web (setupProgress.ts)
export const CAMERA_VIDEO_TIMEOUT_MS = 15 * 60 * 1000

// done: xong · waiting: đang chờ (vòng quay) · upcoming: chưa tới hoặc không xác nhận được · problem: lỗi cần chú ý
export type SetupStepState = 'done' | 'waiting' | 'upcoming' | 'problem'

// Bước "Camera IP có hình" khi thêm camera đếm chim (FARM-FR-012, BR-47): camera đếm chim kết nối trước rồi mới báo tình trạng camera
// IP. NO_SOURCE là nó chưa nhận được địa chỉ (vừa lưu cũng mất khoảng 1 phút), chưa phải lỗi
export function getCameraVideoStep(
  status: DeviceStatus | null,
  cameraStatus: CameraStatus | null,
): { state: SetupStepState; caption?: string } {
  if (status !== 'ONLINE') return { state: 'upcoming', caption: t('Sau khi thiết bị kết nối') }
  if (cameraStatus === 'OK') return { state: 'done' }
  if (cameraStatus === 'NO_SOURCE') return { state: 'waiting', caption: t('Camera đếm chim chưa nhận được địa chỉ camera') }
  return {
    state: isCameraStatusProblem(cameraStatus) ? 'problem' : 'waiting',
    caption: getCameraStatusLabel(cameraStatus),
  }
}

// Đã chờ hình quá lâu: tính từ lúc mở màn chờ, vì mỗi lần sửa địa chỉ camera đếm chim cần thời gian nối lại
export function isCameraVideoOverdue(
  status: DeviceStatus | null,
  cameraStatus: CameraStatus | null,
  startedAt: number,
  now: number,
): boolean {
  return status === 'ONLINE' && cameraStatus !== 'OK' && now - startedAt > CAMERA_VIDEO_TIMEOUT_MS
}

// Việc nên kiểm tra theo tình trạng camera IP, xếp theo thứ tự nên làm, cùng chữ với web (CameraSourceHelp); chưa có lỗi thì rỗng
export function getCameraHelpTexts(cameraStatus: CameraStatus | null): string[] {
  if (cameraStatus === 'AUTH_FAILED') {
    return [
      t('Tài khoản và mật khẩu là của camera IP (đặt lúc cài camera), không phải của ứng dụng này.'),
      t('Mật khẩu có ký tự đặc biệt: nhập lại đúng từng ký tự rồi lưu.'),
    ]
  }
  if (cameraStatus === 'UNREACHABLE') {
    return [
      t('Địa chỉ là IP công cộng của nhà yến, không phải địa chỉ trong mạng nhà (thường bắt đầu bằng 192.168).'),
      t('Cổng là cổng đã mở trên modem về camera, có thể khác 554.'),
      t('Camera đang bật, đã nối mạng và modem đã mở cổng đó về camera.'),
    ]
  }
  if (cameraStatus === 'NO_FRAMES') {
    return [
      t('Camera có trả lời nhưng không gửi hình. Kiểm tra đường dẫn luồng đúng hãng, thử chọn hãng khác.'),
      t('Đóng các ứng dụng khác đang xem camera rồi thử lại, vì camera chỉ nhận một số kết nối cùng lúc.'),
    ]
  }
  return []
}
