import type { Href } from 'expo-router'
import {
  BellIcon,
  ChartLineIcon,
  ClipboardTextIcon,
  HouseIcon,
  UserCircleIcon,
  WarehouseIcon,
  type Icon,
} from 'phosphor-react-native'
import type { Role } from '@/types'

// Một mục trên thanh tab: name là thư mục route trong src/app/(tabs)/
export interface RoleTab {
  name: string
  title: string
  icon: Icon
  // Nút tròn lớn nổi lên khỏi thanh tab (nền xanh loang); mỗi role tối đa một tab
  isFeatured?: boolean
}

// Năm tab của Farm Owner và Domain Expert; tab Cảnh báo là nút tròn nổi giữa thanh
const FARM_SIDE_TABS: readonly RoleTab[] = [
  { name: 'home', title: 'Trang chủ', icon: HouseIcon },
  { name: 'farms', title: 'Trang trại', icon: WarehouseIcon },
  { name: 'alerts', title: 'Cảnh báo', icon: BellIcon, isFeatured: true },
  { name: 'analytics', title: 'Phân tích', icon: ChartLineIcon },
  { name: 'profile', title: 'Tài khoản', icon: UserCircleIcon },
]

// Kỹ thuật viên nhà yến (M-15): cùng mẫu thanh tab, menu theo việc hằng ngày của thợ — nhà được giao, cảnh báo, phiếu công việc
// và bảo trì đến hạn; không có tab Phân tích: số liệu hằng ngày (đàn chim 7 ngày, điều khiển tay, trạng thái ngày) ở tab Lịch sử
// của màn nhà, Phân tích đầy đủ của nhà là trang riêng house-analytics mở từ màn nhà (13/12/2026)
const TECHNICIAN_TABS: readonly RoleTab[] = [
  { name: 'home', title: 'Trang chủ', icon: HouseIcon },
  { name: 'farms', title: 'Nhà yến', icon: WarehouseIcon },
  { name: 'alerts', title: 'Cảnh báo', icon: BellIcon, isFeatured: true },
  { name: 'work', title: 'Công việc', icon: ClipboardTextIcon },
  { name: 'profile', title: 'Tài khoản', icon: UserCircleIcon },
]

/**
 * Tab của từng role trên mobile — chỗ duy nhất cần sửa khi đổi menu.
 * Đổi menu: sửa title/icon, trỏ name sang route thật trong src/app/(tabs)/.
 * Role không có ở đây thì không được vào app: Administrator dùng console web (Report 4 §5.4).
 */
export const ROLE_TABS: Partial<Record<Role, readonly RoleTab[]>> = {
  FARM_OWNER: FARM_SIDE_TABS,
  // Kỹ thuật viên nhà yến (G-20, Report 3 §2.4): cùng mẫu thanh tab, menu riêng; backend chỉ trả nhà được giao
  FARM_TECHNICIAN: TECHNICIAN_TABS,
  // Domain Expert: cùng 5 tab và cùng thanh tab với Farm Owner
  DOMAIN_EXPERT: FARM_SIDE_TABS,
}

// Role được dùng app mobile
export function isMobileRole(role: Role): boolean {
  return (ROLE_TABS[role]?.length ?? 0) > 0
}

// Danh sách tab của role, theo đúng thứ tự trên thanh tab
export function getRoleTabs(role: Role): readonly RoleTab[] {
  return ROLE_TABS[role] ?? []
}

// Tiêu đề của tab theo tên route, lấy ở role đầu tiên có tab đó — màn tạm lấy tiêu đề từ đây; màn riêng của role tự đặt tiêu đề
export function findTabTitle(name: string): string | undefined {
  for (const tabs of Object.values(ROLE_TABS)) {
    const tab = tabs?.find(roleTab => roleTab.name === name)
    if (tab) return tab.title
  }
  return undefined
}

// Màn đầu tiên sau khi đăng nhập: tab đầu của role
export function getRoleHomeHref(role: Role): Href {
  const firstTab = getRoleTabs(role)[0]
  return (firstTab ? `/(tabs)/${firstTab.name}` : '/(auth)/login') as Href
}
