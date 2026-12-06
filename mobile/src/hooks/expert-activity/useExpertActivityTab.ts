import { useState } from 'react'
import { type ActivityTab, resolveActivityTab } from '@/utils/expertActivity.utils'

// Tab đang mở của màn Hoạt động chuyên gia, theo ?tab. Màn còn nằm trong ngăn Tài khoản nên mở lại không dựng lại: đổi tab theo tham
// số mới ngay trong lúc dựng (không mắc ở tab cũ — "Xem tất cả" luôn về tab Quyết định, user 05/12/2026)
export function useExpertActivityTab(tabParam?: string) {
  const requestedTab = resolveActivityTab(tabParam)
  const [tab, setTab] = useState<ActivityTab>(requestedTab)
  const [syncedTab, setSyncedTab] = useState(requestedTab)
  if (requestedTab !== syncedTab) {
    setSyncedTab(requestedTab)
    setTab(requestedTab)
  }
  return [tab, setTab] as const
}
