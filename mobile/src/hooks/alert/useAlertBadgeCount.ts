import { useQuery } from '@tanstack/react-query'
import { alertApi } from '@/services/api/alert.api'
import { ALERT_BADGE_KEY } from '@/utils/notification.utils'

// Số cảnh báo ACTIVE (chưa xác nhận) mọi farm người dùng được xem, theo meta.total của một trang 1 dòng
export function fetchAlertBadgeCount(): Promise<number> {
  return alertApi.list({ status: 'ACTIVE', limit: '1' }).then(response => response.data.meta?.total ?? 0)
}

// Đọc số cảnh báo chờ xác nhận (ô "Cảnh báo chờ xác nhận" ở Trang chủ của kỹ thuật viên); cùng khoá với số của chuông nên dùng
// chung cache — useSyncAlertBadge ở thanh tab lo tải lại định kỳ
export function useAlertBadgeCount(enabled = true) {
  return useQuery({ queryKey: ALERT_BADGE_KEY, queryFn: fetchAlertBadgeCount, enabled })
}
