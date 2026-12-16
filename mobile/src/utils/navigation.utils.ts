import type { Href } from 'expo-router'
import type { User } from '@/types'
import { canPerform } from '@/utils/permission.utils'

// Màn mở từ lối tắt nhận param returnTo = đường dẫn màn gốc, để hiện nút ‹ quay về đúng chỗ (MOBILE_GUIDE §2.3).
// Chỉ nhận đường dẫn trong app: tab, chi tiết cảnh báo, chi tiết phiếu công việc, chuông, việc chờ hoặc Thiết bị — không nhận link ngoài hay
// chuỗi lạ từ deep link
const RETURN_PREFIXES = ['/(tabs)/', '/alert/', '/work-orders/', '/notifications', '/pending-tasks', '/devices'] as const

// Đường dẫn màn gốc hay dùng
export const RETURN_TO_HOME = '/(tabs)/home'
export const RETURN_TO_ANALYTICS = '/(tabs)/analytics'
export const RETURN_TO_ALERTS = '/(tabs)/alerts'
export const RETURN_TO_PROFILE = '/(tabs)/profile'
// Chuông: màn riêng ở stack gốc, ngoài các tab
export const RETURN_TO_NOTIFICATIONS = '/notifications'
// Việc chờ (ngày chờ chấm, việc chờ chuyên gia): màn ở stack gốc
export const RETURN_TO_PENDING_TASKS = '/pending-tasks'
// Trang Thiết bị: màn ở stack gốc
export const RETURN_TO_DEVICES = '/devices'

// Đích xem đàn chim của một nhà (cảnh báo tỉ lệ về tổ): mục Đàn chim của Phân tích, theo ngày, tuần, tháng (ANALYTICS-FR-002).
// Chủ trại, chuyên gia mở tab Phân tích; kỹ thuật viên không có tab đó (thanh tab chuyển tab ẩn về tab đầu) nên mở trang Phân tích
// riêng của nhà (house-analytics, 13/12/2026)
export function getBirdTrendTarget(
  user: User | null,
  houseId: string,
  returnTo: string,
):
  | { pathname: '/house-analytics'; params: { houseId: string; tab: 'birds'; returnTo: string } }
  | { pathname: '/(tabs)/analytics'; params: { houseId: string; tab: 'birds'; returnTo: string } } {
  if (canPerform(user, 'viewTechnicianWork')) {
    return { pathname: '/house-analytics', params: { houseId, tab: 'birds', returnTo } }
  }
  return { pathname: '/(tabs)/analytics', params: { houseId, tab: 'birds', returnTo } }
}

// Màn một nhà: '/(tabs)/farms/<houseId>'
export function buildHouseReturnTo(houseId: string): string {
  return `/(tabs)/farms/${encodeURIComponent(houseId)}`
}

// Chi tiết một cảnh báo: '/alert/<alertId>'
export function buildAlertReturnTo(alertId: string): string {
  return `/alert/${encodeURIComponent(alertId)}`
}

// Chi tiết một phiếu công việc: '/work-orders/<workOrderId>'
export function buildWorkOrderReturnTo(workOrderId: string): string {
  return `/work-orders/${encodeURIComponent(workOrderId)}`
}

// Trang chi tiết một thông báo: '/notifications/<notificationId>'
export function buildNotificationReturnTo(notificationId: string): string {
  return `/notifications/${encodeURIComponent(notificationId)}`
}

// returnTo là màn của stack gốc (chi tiết cảnh báo, chuông), không phải màn trong tab: quay về bằng cách gỡ các màn phía trên
// cho tới màn đó (màn mở tab từ stack gốc đã chồng thêm một bản tab), không mở thêm một bản mới của màn đó
export function isRootStackReturnTo(returnTo: string): boolean {
  return !returnTo.startsWith('/(tabs)/')
}

// Một màn trong stack và trạng thái stack, đủ để xem màn ngay dưới màn hiện tại
interface StackRoute {
  name: string
  params?: object
}
interface StackState {
  index: number
  routes: readonly StackRoute[]
}

// Màn ngay dưới màn hiện tại có đúng route và đủ các tham số này không (vd. chi tiết phiếu → cảnh báo gốc → lại phiếu đó):
// đúng thì nên quay lại thay vì mở chồng thêm, để stack không dài mãi khi đi qua đi lại giữa hai màn
export function isPreviousRoute(state: StackState | undefined, name: string, params: Record<string, string>): boolean {
  const previous = state ? state.routes[state.index - 1] : undefined
  if (previous?.name !== name) return false
  const previousParams = (previous.params ?? {}) as Record<string, unknown>
  return Object.entries(params).every(([key, value]) => previousParams[key] === value)
}

// returnTo có dùng được không: chuỗi bắt đầu bằng một tiền tố trong app, không có "..", "//" hay phần query
export function isSafeReturnTo(value: unknown): value is Href & string {
  if (typeof value !== 'string' || value.length === 0) return false
  if (value.includes('..') || value.includes('//') || value.includes('?') || value.includes('://')) return false
  return RETURN_PREFIXES.some(prefix => value.startsWith(prefix))
}

// Cây trạng thái điều hướng, chỉ phần cần để tìm màn nhà dưới một màn của stack gốc
interface NestedRoute {
  name: string
  params?: object
  state?: NestedState
}
interface NestedState {
  index?: number
  routes: readonly NestedRoute[]
}

// Màn nhà houseId có phải chỗ người dùng vừa đi tới cảnh báo này không, nhìn bộ tab gần nhất bên dưới màn của stack gốc: tab Trang trại
// đang hiện màn nhà đó (nhà → phiếu → cảnh báo), hoặc tab Cảnh báo đang hiện, mở từ màn nhà đó (returnTo = màn nhà) trong khi tab
// Trang trại vẫn giữ màn nhà đó (nhà → tab Cảnh báo lọc nhà → cảnh báo). Có thì trả tham số của màn nhà, để "Đi tới khu vực" quay về
// màn nhà cũ thay vì chồng thêm một bản
export function findHouseScreenBelow(
  rootState: NestedState | undefined,
  houseId: string,
): Record<string, string | undefined> | null {
  if (!rootState) return null
  const currentIndex = rootState.index ?? rootState.routes.length - 1
  const tabState = rootState.routes.slice(0, currentIndex).findLast(route => route.name === '(tabs)')?.state
  if (!tabState) return null
  // Màn trên cùng của một tab: tab có stack riêng (farms) thì màn cuối stack, tab một màn (alerts → alerts/index) thì chính route tab
  const isTab = (route: NestedRoute | undefined, name: string) => route?.name === name || route?.name === `${name}/index`
  const topOfTab = (name: string): NestedRoute | undefined => {
    const tabRoute = tabState.routes.find(route => isTab(route, name))
    const stack = tabRoute?.state
    return stack ? stack.routes[stack.index ?? stack.routes.length - 1] : tabRoute
  }
  const houseRoute = topOfTab('farms')
  const houseParams = (houseRoute?.params ?? {}) as Record<string, string | undefined>
  if (houseRoute?.name !== '[houseId]/index' || houseParams.houseId !== houseId) return null
  const focusedTab = tabState.routes[tabState.index ?? 0]
  if (isTab(focusedTab, 'farms')) return houseParams
  const alertsParams = (topOfTab('alerts')?.params ?? {}) as Record<string, string | undefined>
  return isTab(focusedTab, 'alerts') && alertsParams.returnTo === buildHouseReturnTo(houseId) ? houseParams : null
}

// Tham số nội bộ expo-router tự thêm khi chuyển màn, không phải tham số của màn
const INTERNAL_PARAM_PREFIX = '__'

// Khoá một màn trong stack (dangerouslySingular của Stack.Screen): cùng tên, cùng tham số là cùng một màn, nên mở lại (chạm hai lần
// liền, hay mở lại màn đang nằm dưới) thì đưa màn đó lên chứ không chồng thêm một bản. Khác một tham số thì vẫn là màn khác
export function getScreenInstanceId(name: string, params: Record<string, unknown>): string {
  const entries = Object.entries(params)
    .filter(([key, value]) => !key.startsWith(INTERNAL_PARAM_PREFIX) && value !== undefined)
    .sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0))
  return `${name}?${JSON.stringify(entries)}`
}
