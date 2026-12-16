import { useEffect, useRef, useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import type { DeviceListItem } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'

// Thiết bị đang mở sheet ở màn Thiết bị. Link tới một thiết bị (?deviceId, từ Trang chủ hay thông báo) mở sheet của nó khi danh sách
// đã tải xong; không thấy (đã gỡ, đã chuyển khỏi các nhà được xem) thì báo một lần rồi bỏ tham số, như màn Bảo trì với ?planId.
// isListSettled chỉ đúng khi tải xong mà không lỗi: lỗi mạng thì giữ link, "Thử lại" tải được là sheet mở.
// Sheet đọc bản mới nhất trong danh sách, để trạng thái đổi (socket, tải lại) thì sheet đổi theo
export function useOpenedDevice(items: readonly DeviceListItem[], isListSettled: boolean, showToast: (message: string) => void) {
  const { deviceId: linkedDeviceId } = useLocalSearchParams<{ deviceId?: string }>()
  const [pickedDeviceId, setPickedDeviceId] = useState<string | null>(null)
  const openedDeviceId = pickedDeviceId ?? (linkedDeviceId || null)
  const openedItem = items.find(item => item.entry.device._id === openedDeviceId) ?? null
  const reportedMissingId = useRef<string | null>(null)
  const missingLinkId =
    linkedDeviceId && pickedDeviceId === null && isListSettled && openedItem === null ? linkedDeviceId : undefined

  useEffect(() => {
    if (!missingLinkId || reportedMissingId.current === missingLinkId) return
    reportedMissingId.current = missingLinkId
    showToast(t('Không tìm thấy thiết bị này, có thể đã được gỡ hoặc chuyển sang nhà khác'))
    router.setParams({ deviceId: '' })
  }, [missingLinkId, showToast])

  return {
    openedItem,
    open: (item: DeviceListItem) => setPickedDeviceId(item.entry.device._id),
    // Đóng sheet: bỏ cả tham số deviceId để sheet không tự mở lại
    close: () => {
      setPickedDeviceId(null)
      if (linkedDeviceId) router.setParams({ deviceId: '' })
    },
  }
}
