import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'

// Hỏi lại danh sách controller mỗi lần này khi còn việc chờ heartbeat báo kết quả (đổi Wi-Fi, cập nhật firmware), như web
// (WIFI_CHANGE_POLL_MS 5 giây)
const REFRESH_INTERVAL_MS = 5_000

// Đang chờ thiết bị báo kết quả thì tải lại danh sách controller định kỳ; hết chờ hoặc rời màn thì thôi
export function useRefreshControllersWhile(isWaiting: boolean) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!isWaiting) return
    const timer = setInterval(
      () => void queryClient.invalidateQueries({ queryKey: ['devices', 'sensor-nodes'] }),
      REFRESH_INTERVAL_MS,
    )
    return () => clearInterval(timer)
  }, [isWaiting, queryClient])
}
