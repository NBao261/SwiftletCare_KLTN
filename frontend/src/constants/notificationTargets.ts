import { canAccessPath } from '@/constants/roles'
import { HEALTH_REPORT_PATH, type HealthReportState } from '@/components/common/healthReport.utils'
import type { AppNotification, Role } from '@/types'

// Việc trang đích mở sẵn khi vào từ thông báo; id đi qua history state, không lên URL (FE_Design 13.16)
export interface NotificationFocusState {
  workOrderId?: string
  deviceId?: string
  healthDayId?: string
  reviewId?: string
  installationPlanId?: string
}

export interface NotificationTarget {
  path: string
  state?: HealthReportState | NotificationFocusState
}

// Trang mở ra khi bấm một thông báo trong ứng dụng; null = chỉ đánh dấu đã đọc
export function notificationTarget(notification: Pick<AppNotification, 'ref' | 'farm_id' | 'house_id'>, role: Role | undefined): NotificationTarget | null {
  const ref = notification.ref
  let target: NotificationTarget | null = null
  if (!ref) {
    // Thông báo không gắn đối tượng của Administrator là yêu cầu xoá tài khoản và lời nhắc
    target = role === 'ADMIN' ? { path: '/account-requests' } : null
  } else if (ref.kind === 'alert') {
    target = role === 'DOMAIN_EXPERT'
      ? { path: `/domain-expert/alert-verdicts?alertId=${ref.id}` }
      : { path: `/alerts?highlight=${ref.id}` }
  } else if (ref.kind === 'health_report') {
    target = { path: HEALTH_REPORT_PATH, state: { reportId: ref.id } }
  } else if (ref.kind === 'health_day') {
    target = { path: '/health', state: { healthDayId: ref.id } }
  } else if (ref.kind === 'expert_decision') {
    target = { path: '/domain-expert/history' }
  } else if (ref.kind === 'parameter_review') {
    // trang tự chọn tab đúng loại và bỏ lọc "chờ duyệt" để mục đã quyết định vẫn hiện
    target = { path: '/domain-expert/reviews', state: { reviewId: ref.id } }
  } else if (ref.kind === 'coefficient_proposal') {
    target = { path: '/domain-expert/reviews?tab=proposals', state: { reviewId: ref.id } }
  } else if (ref.kind === 'weather_rules') {
    // đề xuất luật của Farm Owner chờ duyệt; trang chọn nhà ở thanh lọc
    target = { path: '/domain-expert/weather-rules' }
  } else if (ref.kind === 'config_profile') {
    target = { path: '/domain-expert/profiles' }
  } else if (ref.kind === 'recommendation_rule') {
    target = { path: '/domain-expert/recommendation-rules' }
  } else if (ref.kind === 'harvest_cycle') {
    // Lời nhắc viết kết luận mùa vụ: chuyên gia viết ở trang báo cáo và kết luận
    target = { path: '/domain-expert/reports?tab=harvest-cycles' }
  } else if (ref.kind === 'work_order') {
    // Administrator chỉ nhận phiếu cần thiết bị thay, cấp ở trang Yêu cầu thiết bị thay
    target = role === 'ADMIN' ? { path: '/system/replacement-requests' } : { path: '/work-orders', state: { workOrderId: ref.id } }
  } else if (ref.kind === 'installation_plan') {
    // Farm Owner, Kỹ thuật viên xem kế hoạch ở trang nhà; Administrator cấp máy ở trang kế hoạch
    if (role === 'ADMIN') target = { path: '/system/installation-plans', state: { installationPlanId: ref.id } }
    else if (notification.farm_id && notification.house_id) target = { path: `/farms/${notification.farm_id}/houses/${notification.house_id}` }
  } else if (ref.kind === 'device_action') {
    // Trang Thiết bị của Administrator là bảng khác, không có ngăn chi tiết theo mã
    target = role === 'ADMIN' ? { path: '/devices' } : { path: '/devices', state: { deviceId: ref.id } }
  } else if (ref.kind === 'invitation') {
    // tìm lời mời rồi mở trang chấp nhận / từ chối như link trong thư
    target = { path: `/invitations/received/${ref.id}` }
  }
  // Role không vào được trang đích thì chỉ đánh dấu đã đọc, không đưa về /403
  if (target && !canAccessPath(role, target.path.split('?')[0])) return null
  return target
}

// Khung lọc farm, nhà cần đặt trước khi mở mục của thông báo; Administrator và lời mời không có khung này
export function notificationScope(
  notification: Pick<AppNotification, 'ref' | 'farm_id' | 'house_id'>, role: Role | undefined,
): { farmId: string; houseId: string } | null {
  if (!notification.farm_id || role === 'ADMIN' || notification.ref?.kind === 'invitation') return null
  return { farmId: notification.farm_id, houseId: notification.house_id ?? '' }
}
