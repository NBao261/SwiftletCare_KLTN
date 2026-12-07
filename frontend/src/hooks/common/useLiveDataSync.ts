import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { getSocket, onDataChanged } from '@/lib/socket'
import { useSocket } from '@/hooks/common/useSocket'

// Gom các sự kiện sát nhau (một thao tác ghi nhiều bảng) thành một lần tải lại
const REFRESH_DELAY_MS = 400

// Chỉ tải lại các truy vấn đang hiện trên màn; truy vấn khác tải khi mở lại
export function refreshVisibleData(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ predicate: query => query.meta?.liveSync !== false })
}

// Mount 1 lần trong AppShell: dữ liệu đổi ở đâu (người khác, job nền, thiết bị) thì trang đang mở cập nhật theo
export function useLiveDataSync(): void {
  useSocket()
  const queryClient = useQueryClient()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const schedule = () => {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        void refreshVisibleData(queryClient)
      }, REFRESH_DELAY_MS)
    }
    const offChanged = onDataChanged(schedule)
    // Kết nối lại sau khi rớt mạng: có thể đã lỡ sự kiện nên tải lại một lần
    const socket = getSocket()
    const onReconnect = () => schedule()
    socket.io.on('reconnect', onReconnect)
    return () => {
      offChanged()
      socket.io.off('reconnect', onReconnect)
      if (timer) clearTimeout(timer)
    }
  }, [queryClient])
}
