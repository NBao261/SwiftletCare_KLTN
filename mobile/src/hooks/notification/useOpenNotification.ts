import { useCallback } from 'react'
import { router } from 'expo-router'
import { useMarkNotificationRead } from '@/hooks/notification/useMarkNotificationRead'
import { useAuthStore } from '@/stores/authStore'
import type { InAppNotification } from '@/types'
import { RETURN_TO_NOTIFICATIONS } from '@/utils/navigation.utils'
import type { NotificationTarget } from '@/utils/notification.utils'
import { canPerform } from '@/utils/permission.utils'

// Mở trang chi tiết của đúng cảnh báo đó, chồng lên chuông nên nút ‹ quay về chuông
export function openAlertFromBell(alertId: string) {
  router.push({ pathname: '/alert/[alertId]', params: { alertId } })
}

// Mở đúng màn có việc của một thông báo (nút ở trang chi tiết thông báo): cảnh báo ở trang chi tiết cảnh báo, báo cáo ở màn chi tiết báo cáo
// (chuyên gia: trang báo cáo riêng có kết luận), phiếu công việc, ngày đánh giá, luật thời tiết ở Cài đặt nhà, mùa vụ ở màn Thu hoạch,
// hồ sơ cấu hình, luật khuyến nghị, kế hoạch lắp đặt, thiết bị ở màn Thiết bị, quyết định của chuyên gia ở Hoạt động chuyên gia.
// Mục duyệt và gợi ý hệ số mở thẳng sheet ngay trên trang chi tiết nên không đi qua đây.
// returnTo: màn đã mở nút này (trang chi tiết thông báo) — màn đích nằm trong một tab (Cài đặt nhà, Hoạt động chuyên gia) thì ‹ về đó,
// không về màn gốc của tab
export function openNotificationTarget(target: NotificationTarget, returnTo: string = RETURN_TO_NOTIFICATIONS) {
  if (target.kind === 'alert') {
    openAlertFromBell(target.alertId)
    return
  }
  if (target.kind === 'report') {
    if (canPerform(useAuthStore.getState().user, 'viewExpertQueue')) {
      router.push({ pathname: '/report-detail/[reportId]', params: { reportId: target.reportId } })
      return
    }
    router.push({ pathname: '/health/report/[reportId]', params: { reportId: target.reportId } })
    return
  }
  if (target.kind === 'workOrder') {
    router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: target.workOrderId } })
    return
  }
  if (target.kind === 'healthDay') {
    router.push({ pathname: '/health/[dayId]', params: { dayId: target.dayId } })
    return
  }
  if (target.kind === 'expertQueue') {
    router.push('/pending-tasks')
    return
  }
  if (target.kind === 'weatherRules') {
    router.navigate({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: target.houseId, section: 'weather', returnTo },
    })
    return
  }
  if (target.kind === 'harvestCycle') {
    router.push({ pathname: '/harvests', params: { cycleId: target.cycleId } })
    return
  }
  if (target.kind === 'configProfile') {
    router.push({ pathname: '/profiles', params: { profileId: target.profileId } })
    return
  }
  if (target.kind === 'recommendationRule') {
    router.push({ pathname: '/recommendation-rules', params: { ruleId: target.ruleId } })
    return
  }
  if (target.kind === 'installationPlan') {
    router.push({ pathname: '/installation/[houseId]', params: { houseId: target.houseId } })
    return
  }
  if (target.kind === 'device') {
    router.push({ pathname: '/devices', params: { deviceId: target.deviceId } })
    return
  }
  if (target.kind === 'expertActivity') router.push({ pathname: '/(tabs)/profile/expert-activity', params: { returnTo } })
}

// Bấm một thông báo trong chuông: đánh dấu đã đọc (số giảm ngay) rồi mở trang chi tiết của thông báo đó; trang chi tiết có nút mở thẳng
// việc của thông báo (sheet duyệt, cảnh báo, phiếu công việc…)
export function useOpenNotification() {
  const markRead = useMarkNotificationRead()
  const markNotificationRead = markRead.mutate

  return useCallback(
    (notification: InAppNotification) => {
      if (!notification.read_at) markNotificationRead(notification._id)
      router.push({ pathname: '/notifications/[notificationId]', params: { notificationId: notification._id } })
    },
    [markNotificationRead],
  )
}
