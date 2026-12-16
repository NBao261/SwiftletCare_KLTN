import { useLocation } from 'react-router-dom'
import { useBreadcrumbStore } from '@/stores/breadcrumbStore'
import { useHeaderSlotStore } from '@/stores/headerSlotStore'
import { cn } from '@/lib/cn'
import { useNavigationLabel } from '@/hooks/common/useNavigationLabel'
import { useDocumentTitle } from '@/hooks/common/useDocumentTitle'
import type { MenuItem, MenuSection } from '@/components/layouts/AppSidebar'
import { activeTabPath, isMenuItemActive } from '@/lib/menuMatch'
import { ALL_MENU_ITEMS } from '@/components/layouts/menuCatalog'
import NotificationPopover from '@/components/common/NotificationPopover'
import ProfilePopover from '@/components/common/ProfilePopover'
import LanguageToggle from '@/components/common/LanguageToggle'

// Trang không nằm trên sidebar: Cài đặt (và Quyền riêng tư) mở từ menu avatar, Thông báo mở từ chuông
const AVATAR_MENU_PAGES: Pick<MenuItem, 'label' | 'path' | 'tabs'>[] = [
  { label: 'Cài đặt', path: '/settings' },
  { label: 'Thông báo', path: '/notifications' },
]

// Tên trang + base path theo route hiện tại, tra trong chính menu của role đang đăng nhập.
function usePageTitle(menuSections: MenuSection[]): { label: string; to: string } {
  const { pathname } = useLocation()
  const navigationLabel = useNavigationLabel()
  const items = [...menuSections.flatMap(section => section.items), ...AVATAR_MENU_PAGES]
  // Trang ẩn khỏi menu của role (VD Tech mở Tham số từ ngăn thiết bị) vẫn có tên trang, không hiện "SwiftletCare"
  const match = items.find(item => isMenuItemActive(item, pathname)) ?? ALL_MENU_ITEMS.find(item => isMenuItemActive(item, pathname))
  // Tên trang luôn là tên mục sidebar vừa bấm; tab đang mở đã sáng ở hàng tab (SectionTabs). Gốc breadcrumb là tab đó
  const tabPath = activeTabPath(match?.tabs ?? [], pathname)
  return { label: match ? navigationLabel(match.label) : 'SwiftletCare', to: tabPath ?? match?.path ?? pathname }
}

// `elevated` = nội dung đang cuộn bên dưới header → hiện viền mờ để tách header khỏi nội dung
export default function AppHeader({ menuSections, elevated = false }: { menuSections: MenuSection[]; elevated?: boolean }) {
  const setHeaderSlot = useHeaderSlotStore(state => state.setSlot)
  const setTitleSlot = useHeaderSlotStore(state => state.setTitleSlot)
  const page = usePageTitle(menuSections)
  const registeredTrail = useBreadcrumbStore(s => s.trail)
  // Tab trình duyệt ghi trang đang xem: mục con (VD tên nhà, Zone) trước, tên trang sau
  useDocumentTitle(registeredTrail.at(-1)?.label, page.label === 'SwiftletCare' ? undefined : page.label)

  return (
    // Kính vẽ ở lớp nền -z-10 để kính của popup con không bị cắt; flex-wrap cho thanh phạm vi dưới xl (SH-07)
    <header className="relative isolate flex min-h-16 flex-wrap items-center gap-x-3 gap-y-2 px-6 py-3 lg:px-8">
      {/* Kính trong (glassmorphism): chỉ phủ 10% trắng + blur; khi cuộn thêm viền sáng */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-0 -z-10 border-b bg-white/10 backdrop-blur-lg backdrop-saturate-150 transition-[border-color,box-shadow] duration-300',
          elevated ? 'border-white/60 shadow-glass' : 'border-transparent',
        )}
      />

      {/* Trái: chỉ tên trang (h1); nhà, Zone đang xem đã có ở thanh lọc và nút "← Quay lại", không lặp "/ nhà / Zone"; tối đa 2 dòng ở mọi cỡ màn để tên dài (EN) cạnh thanh lọc không bị cắt (SH-05) */}
      <div className="order-1 flex min-w-0 flex-1 items-baseline gap-1.5">
        <h1 className="min-w-0 line-clamp-2 text-xl font-extrabold tracking-tight text-charcoal sm:text-2xl">{page.label}</h1>
        {/* Chỗ cho huy hiệu của trang, cạnh tên trang; trống thì ẩn */}
        <div ref={setTitleSlot} className="flex shrink-0 items-center self-center empty:hidden" />
      </div>

      {/* Thanh phạm vi: từ xl cùng hàng tên trang, dưới xl xuống hàng riêng */}
      <div ref={setHeaderSlot} className="order-3 flex basis-full empty:hidden xl:order-2 xl:basis-auto" />

      {/* Menu avatar là nơi duy nhất có Cài đặt, Quyền riêng tư, Đăng xuất; chuông luôn ở góc trên phải, từ lg avatar nằm ở chân sidebar */}
      <div className="order-2 flex shrink-0 items-center gap-3 xl:order-3">
        <div className="max-sm:hidden">
          <LanguageToggle />
        </div>
        {/* Mọi role có hộp thông báo; tab Cảnh báo chỉ cho role vào được /alerts */}
        <NotificationPopover />
        <div className="lg:hidden">
          <ProfilePopover />
        </div>
      </div>
    </header>
  )
}
