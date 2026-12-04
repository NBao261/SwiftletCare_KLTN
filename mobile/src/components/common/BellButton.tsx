import { router, useNavigation } from 'expo-router'
import { BellIcon } from 'phosphor-react-native'
import { IconButton } from '@/components/ui/icon-button'
import { useBellCounts } from '@/hooks/notification/useBellCounts'
import { useAuthStore } from '@/stores/authStore'
import { isRouteBelow } from '@/utils/navigation.utils'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'

// Tên route của màn chuông trong stack gốc (src/app/notifications/index.tsx)
const BELL_ROUTE_NAME = 'notifications/index'

// Chuông dùng chung ở đầu Trang chủ, tab Trang trại và tab Cảnh báo: số = thông báo chưa đọc + cảnh báo chưa xác nhận, bấm mở màn chuông
// (hai mục Thông báo | Cảnh báo). Màn chuông là màn riêng ở stack gốc (thanh tab ẩn, nút ‹ quay về đây), chỉ mở cho Farm Owner và kỹ thuật viên
export function BellButton() {
  const user = useAuthStore(state => state.user)
  const navigation = useNavigation()
  const { total } = useBellCounts()
  // Màn có chuông mở từ chính chuông (chuông → thông báo → màn Công việc của kỹ thuật viên ở stack gốc): quay về chuông đang có
  // thay vì chồng thêm một màn chuông nữa
  const openBell = () => {
    if (isRouteBelow(navigation.getState(), BELL_ROUTE_NAME)) router.dismissTo('/notifications')
    else router.push('/notifications')
  }

  return (
    <IconButton
      icon={BellIcon}
      label={t('Thông báo')}
      badgeCount={total}
      onPress={canPerform(user, 'viewBell') ? openBell : undefined}
    />
  )
}
