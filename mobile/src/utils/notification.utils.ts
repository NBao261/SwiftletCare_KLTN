import type { InfiniteData } from '@tanstack/react-query'
import type { ApiResponse, InAppNotification } from '@/types'
import { t } from '@/utils/i18n.utils'

// Cache của useNotifications: các trang GET /notifications
export type NotificationPages = InfiniteData<ApiResponse<InAppNotification[]>, unknown>

// Khoá cache hộp thông báo và số chưa đọc — hook đọc, socket và thao tác đọc cùng ghi vào đây
export const NOTIFICATION_LIST_KEY = ['notifications', 'list'] as const
export const NOTIFICATION_UNREAD_KEY = ['notifications', 'unread-count'] as const
// Số cảnh báo chưa xác nhận cho badge (useSyncAlertBadge)
export const ALERT_BADGE_KEY = ['alerts', 'badge'] as const

// Bấm một thông báo thì đi đâu: cảnh báo mở đúng cảnh báo ở tab Cảnh báo, báo cáo mở tab Phân tích, Work Order mở trang chi tiết
// Work Order (G-21), ngày đánh giá mở health/[dayId] (MF-06), thay đổi chờ duyệt và gợi ý hệ số (chỉ gửi chuyên gia) mở Việc chờ
// chuyên gia, luật bù thời tiết mở mục đó trong Cài đặt nhà (id là nhà), mùa vụ mở màn Thu hoạch, hồ sơ cấu hình và luật khuyến
// nghị mở đúng hồ sơ / luật đó (01/12/2026), kế hoạch lắp đặt mở trang kế hoạch của nhà và thao tác trên thiết bị mở màn Thiết
// bị với đúng thiết bị đó (13/12/2026), còn lại mở trang chi tiết thông báo
export type NotificationTarget =
  | { kind: 'alert'; alertId: string }
  | { kind: 'report'; reportId: string }
  | { kind: 'workOrder'; workOrderId: string }
  | { kind: 'healthDay'; dayId: string }
  | { kind: 'expertQueue' }
  | { kind: 'weatherRules'; houseId: string }
  | { kind: 'harvestCycle'; cycleId: string }
  | { kind: 'configProfile'; profileId: string }
  | { kind: 'recommendationRule'; ruleId: string }
  | { kind: 'expertActivity' }
  | { kind: 'invitation'; invitationId: string }
  | { kind: 'installationPlan'; houseId: string }
  | { kind: 'device'; deviceId: string }
  | { kind: 'detail'; notificationId: string }

export function getNotificationTarget(notification: InAppNotification): NotificationTarget {
  if (notification.ref?.kind === 'alert') return { kind: 'alert', alertId: notification.ref.id }
  if (notification.ref?.kind === 'health_report') return { kind: 'report', reportId: notification.ref.id }
  if (notification.ref?.kind === 'work_order') return { kind: 'workOrder', workOrderId: notification.ref.id }
  if (notification.ref?.kind === 'health_day') return { kind: 'healthDay', dayId: notification.ref.id }
  if (notification.ref?.kind === 'parameter_review' || notification.ref?.kind === 'coefficient_proposal') return { kind: 'expertQueue' }
  if (notification.ref?.kind === 'weather_rules') return { kind: 'weatherRules', houseId: notification.ref.id }
  if (notification.ref?.kind === 'harvest_cycle') return { kind: 'harvestCycle', cycleId: notification.ref.id }
  if (notification.ref?.kind === 'config_profile') return { kind: 'configProfile', profileId: notification.ref.id }
  if (notification.ref?.kind === 'recommendation_rule') return { kind: 'recommendationRule', ruleId: notification.ref.id }
  if (notification.ref?.kind === 'expert_decision') return { kind: 'expertActivity' }
  // Lời mời vào farm: trả lời ngay trên trang chi tiết thông báo (Chấp nhận / Từ chối), như web
  if (notification.ref?.kind === 'invitation') return { kind: 'invitation', invitationId: notification.ref.id }
  // Kế hoạch lắp đặt: trang kế hoạch theo nhà, nên cần house_id; thiếu (nhà đã xoá) thì ở lại trang chi tiết
  if (notification.ref?.kind === 'installation_plan' && notification.house_id) {
    return { kind: 'installationPlan', houseId: notification.house_id }
  }
  // Kỹ thuật viên hay Quản trị viên vừa thao tác trên thiết bị: ref.id là _id của thiết bị, màn Thiết bị mở sẵn chi tiết của nó
  if (notification.ref?.kind === 'device_action' && notification.ref.id) return { kind: 'device', deviceId: notification.ref.id }
  return { kind: 'detail', notificationId: notification._id }
}

// Nhóm của một thông báo để mỗi nhóm có icon riêng ở chuông. Lời nhắc ("Nhắc việc: …", expertReminder.service) mang ref của việc được
// nhắc (cảnh báo, báo cáo, mùa vụ) nên nhận theo tiêu đề trước; còn lại theo ref.kind
export type NotificationGroup =
  | 'reminder'
  | 'review'
  | 'expertDecision'
  | 'report'
  | 'healthDay'
  | 'workOrder'
  | 'device'
  | 'harvest'
  | 'other'

const REMINDER_PREFIX = 'Nhắc việc:'

export function getNotificationGroup(notification: Pick<InAppNotification, 'ref' | 'title'>): NotificationGroup {
  if (notification.title.startsWith(REMINDER_PREFIX)) return 'reminder'
  switch (notification.ref?.kind) {
    case 'parameter_review':
    case 'coefficient_proposal':
    case 'weather_rules':
    case 'config_profile':
    case 'recommendation_rule':
      return 'review'
    case 'expert_decision':
      return 'expertDecision'
    case 'health_report':
      return 'report'
    case 'health_day':
      return 'healthDay'
    case 'work_order':
      return 'workOrder'
    case 'device_action':
      return 'device'
    case 'harvest_cycle':
      return 'harvest'
    default:
      return 'other'
  }
}

// Thông báo về một cảnh báo: chuông xếp vào mục Cảnh báo (cùng cảnh báo đó), không hiện ở mục Thông báo và không tính vào số của mục này
export function isAlertNotification(notification: Pick<InAppNotification, 'ref'>): boolean {
  return notification.ref?.kind === 'alert'
}

// Chữ nút chuyển tới màn có thao tác của thông báo (chuông); thông báo chỉ để đọc thì không có nút — đọc đủ ngay trong dòng
export function getNotificationActionLabel(target: NotificationTarget): string | null {
  switch (target.kind) {
    case 'alert':
      return t('Xem cảnh báo')
    case 'report':
      return t('Xem báo cáo')
    case 'workOrder':
      return t('Mở phiếu')
    case 'healthDay':
      return t('Xem ngày')
    case 'expertQueue':
      return t('Xử lý')
    case 'weatherRules':
      return t('Xem luật')
    case 'harvestCycle':
      return t('Xem mùa vụ')
    case 'configProfile':
      return t('Xem hồ sơ')
    case 'recommendationRule':
      return t('Xem luật')
    case 'expertActivity':
      return t('Xem hoạt động chuyên gia')
    case 'installationPlan':
      return t('Mở kế hoạch lắp đặt')
    case 'device':
      return t('Xem thiết bị')
    default:
      return null
  }
}

// Thông báo về quyết định của chuyên gia hoặc cảnh báo: trạng thái cảnh báo có thể vừa đổi (bác bỏ → DISMISSED) mà backend
// không gửi sự kiện riêng, nên số và danh sách cảnh báo phải tải lại
export function affectsAlerts(notification: InAppNotification): boolean {
  return notification.ref?.kind === 'expert_decision' || notification.ref?.kind === 'alert'
}

// Thông báo có thể kèm Work Order vừa đổi phía server (job kiểm phục hồi chuyển chờ duyệt, sự cố quay lại về "Đang làm", cảnh báo
// hoặc chuyên gia cần tới nhà mở Work Order mới) mà không có sự kiện riêng, nên danh sách, chi tiết, số Work Order phải tải lại
export function affectsWorkOrders(notification: InAppNotification): boolean {
  return notification.ref?.kind === 'work_order' || affectsAlerts(notification)
}

// Tìm một thông báo trong các trang đã tải (backend không có GET /notifications/{id})
export function findNotificationInPages(
  pages: NotificationPages | undefined,
  notificationId: string,
): InAppNotification | null {
  for (const page of pages?.pages ?? []) {
    const found = page.data.find(notification => notification._id === notificationId)
    if (found) return found
  }
  return null
}

// Thông báo mới qua socket: chèn lên đầu trang 1, tăng meta.total để việc tải thêm trang vẫn đúng. Đã có thì giữ nguyên
export function prependNotification(
  pages: NotificationPages | undefined,
  notification: InAppNotification,
): NotificationPages | undefined {
  if (!pages || pages.pages.length === 0) return pages
  if (findNotificationInPages(pages, notification._id)) return pages
  const [firstPage, ...restPages] = pages.pages
  const total = firstPage.meta?.total
  return {
    ...pages,
    pages: [
      {
        ...firstPage,
        data: [notification, ...firstPage.data],
        meta: { ...firstPage.meta, ...(total !== undefined ? { total: total + 1 } : {}) },
      },
      ...restPages,
    ],
  }
}

// Đánh dấu đã đọc trong cache; notificationId null là mọi thông báo
// Bỏ các thông báo vừa xoá khỏi các trang đã tải; meta.total của mỗi trang giảm đúng số đã bỏ để việc tải thêm trang vẫn đúng
export function removeFromPages(
  pages: NotificationPages | undefined,
  shouldRemove: (notification: InAppNotification) => boolean,
): NotificationPages | undefined {
  if (!pages) return pages
  const removed = pages.pages.reduce((count, page) => count + page.data.filter(shouldRemove).length, 0)
  if (removed === 0) return pages
  return {
    ...pages,
    pages: pages.pages.map(page => {
      const total = page.meta?.total
      return {
        ...page,
        data: page.data.filter(notification => !shouldRemove(notification)),
        ...(page.meta ? { meta: { ...page.meta, ...(total !== undefined ? { total: Math.max(0, total - removed) } : {}) } } : {}),
      }
    }),
  }
}

export function markReadInPages(
  pages: NotificationPages | undefined,
  notificationId: string | null,
  readAt: string,
): NotificationPages | undefined {
  if (!pages) return pages
  return {
    ...pages,
    pages: pages.pages.map(page => ({
      ...page,
      data: page.data.map(notification =>
        !notification.read_at && (notificationId === null || notification._id === notificationId)
          ? { ...notification, read_at: readAt }
          : notification,
      ),
    })),
  }
}

// Tập id vừa nhận qua socket để không đếm trùng (sự kiện gửi lại, hoặc đến sau khi danh sách đã tải có dòng đó).
// Giữ tối đa limit id gần nhất; Set giữ thứ tự thêm nên id cũ nhất đứng đầu
export function createRecentIdSet(limit: number) {
  const ids = new Set<string>()
  return {
    has: (id: string) => ids.has(id),
    add: (id: string) => {
      ids.add(id)
      if (ids.size > limit) ids.delete(ids.values().next().value as string)
    },
    clear: () => ids.clear(),
  }
}

// Gộp nhiều lần gọi trong delayMs thành một lần chạy ở cuối: nhiều cảnh báo đến dồn dập chỉ tải lại danh sách một lần
export function createTrailingRunner(run: () => void, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    schedule: () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        run()
      }, delayMs)
    },
    cancel: () => {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}

// Thông báo đẩy (FCM) mang data { kind, id } như ref của thông báo trong app (push.service backend): bấm vào thì mở cùng chỗ
// với bấm thông báo trong chuông. data lạ hoặc thiếu thì mở chuông
export type PushTarget = Exclude<NotificationTarget, { kind: 'detail' }> | { kind: 'bell' }

export function getPushTarget(data: unknown): PushTarget {
  const record = data !== null && typeof data === 'object' ? (data as Record<string, unknown>) : {}
  const id = typeof record.id === 'string' && record.id ? record.id : null
  if (id && record.kind === 'alert') return { kind: 'alert', alertId: id }
  if (id && record.kind === 'health_report') return { kind: 'report', reportId: id }
  if (id && record.kind === 'work_order') return { kind: 'workOrder', workOrderId: id }
  if (id && record.kind === 'health_day') return { kind: 'healthDay', dayId: id }
  return { kind: 'bell' }
}
