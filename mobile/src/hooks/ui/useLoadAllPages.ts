import { useEffect } from 'react'

interface PagedQuery {
  hasNextPage: boolean
  isFetchingNextPage: boolean
  // Lần tải trang kế vừa lỗi: dừng, không gọi lại liên tục (kéo xuống tải lại để thử lại)
  isFetchNextPageError?: boolean
  fetchNextPage: () => unknown
}

// Danh sách phân trang hiện đủ, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp tới hết; danh sách dài thì màn
// đặt trong khung cố định cuộn bên trong (CappedList) hoặc để cả màn cuộn. enabled false: chưa cần danh sách này thì không tải
export function useLoadAllPages(query: PagedQuery, enabled = true) {
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError = false, fetchNextPage } = query
  useEffect(() => {
    if (enabled && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage()
  }, [enabled, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])
}
