import { usePendingWork } from '@/hooks/expert-activity/usePendingWork'
import { usePendingHealthDays } from '@/hooks/health/usePendingHealthDays'
import { useAuthStore } from '@/stores/authStore'
import type { ExpertQueueKind, InAppNotification, NotificationRef } from '@/types'
import { getDisagreementWindow } from '@/utils/expertQueue.utils'
import { getVietnamDate } from '@/utils/date.utils'
import { getPendingRatingRange } from '@/utils/healthDay.utils'
import { canPerform } from '@/utils/permission.utils'

// Việc của một thông báo: còn chờ người dùng, đã có người xử lý, hoặc thông báo chỉ để biết (không có việc)
export type NotificationWorkState = 'pending' | 'done' | null

// Loại thông báo là việc của chuyên gia: duyệt, gợi ý hệ số, báo cáo và ngày cần kết luận, đề xuất luật thời tiết, hồ sơ, luật, mùa vụ
const EXPERT_WORK_KINDS: ReadonlySet<NotificationRef['kind']> = new Set([
  'parameter_review',
  'coefficient_proposal',
  'health_report',
  'health_day',
  'weather_rules',
  'config_profile',
  'recommendation_rule',
  'harvest_cycle',
])
// Loại việc của hàng việc chờ ứng với loại thông báo, để biết danh sách loại đó đã tải đủ chưa
const QUEUE_KIND_OF_REF: Partial<Record<NotificationRef['kind'], ExpertQueueKind>> = {
  weather_rules: 'weather_proposal',
  config_profile: 'profile_draft',
  recommendation_rule: 'recommendation_rule',
  harvest_cycle: 'season_conclusion',
}
// Loại thông báo là việc của chủ trại, kỹ thuật viên: ngày chờ chấm
const ASSESSOR_WORK_KINDS: ReadonlySet<NotificationRef['kind']> = new Set(['health_day'])

// Nhãn "Cần xử lý" / "Đã xử lý" của thông báo trong chuông (user, 01/12/2026): thông báo trỏ tới thứ còn chờ người dùng thì "Cần xử
// lý", trỏ tới việc đã xong thì "Đã xử lý". Chuyên gia đọc việc chờ của usePendingWork (cùng số với thanh tab, Trang chủ); chủ trại,
// kỹ thuật viên đọc ngày chờ chấm. Chưa tải xong thì trả null để không hiện sai "Đã xử lý"
export function usePendingNotificationState(): (notification: InAppNotification) => NotificationWorkState {
  const user = useAuthStore(state => state.user)
  const isExpert = canPerform(user, 'viewExpertQueue')
  const canRate = canPerform(user, 'rateHealthDay')
  const pendingWork = usePendingWork()
  const pendingDays = usePendingHealthDays(canRate)
  const workKinds = isExpert ? EXPERT_WORK_KINDS : canRate ? ASSESSOR_WORK_KINDS : new Set<NotificationRef['kind']>()
  const isReady = isExpert ? !pendingWork.isLoading && !pendingWork.isError : !pendingDays.isLoading && !pendingDays.isError
  const pendingIds = isExpert ? pendingWork.pendingRefIds : new Set(pendingDays.data.map(day => day._id))
  // Ngày lệch chỉ được tải trong khoảng của hàng việc chờ: thông báo cũ hơn không biết chắc đã xong
  const disagreementFrom = getDisagreementWindow(getVietnamDate()).from

  return notification => {
    const ref = notification.ref
    if (!ref?.id || !workKinds.has(ref.kind) || !isReady) return null
    if (pendingIds.has(ref.id)) return 'pending'
    if (isExpert) {
      const queueKind = QUEUE_KIND_OF_REF[ref.kind]
      if (queueKind && pendingWork.partialKinds.has(queueKind)) return null
      if (ref.kind === 'health_day' && getVietnamDate(Date.parse(notification.created_at)) < disagreementFrom) return null
    } else if (getVietnamDate(Date.parse(notification.created_at)) < getPendingRatingRange().from) {
      // Ngày quá hạn chấm không còn trong danh sách chờ nhưng cũng không phải "đã xử lý"
      return null
    }
    return 'done'
  }
}
