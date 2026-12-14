import type { AnalyticsRange } from '@/types'

// Ba nhóm của trang Phân tích: Môi trường · Thiết bị (web gọi là Vận hành thiết bị; tên ngắn trên mobile, user 09/12/2026) · So sánh nhà
export type AnalyticsGroup = 'env' | 'ops' | 'houses'

// Mục con của một nhóm: mỗi lần chỉ hiện một mục. Giữ các id cũ (birds, env, control, harvest, reports, verdicts, houses)
// để lối tắt từ màn khác (tham số `tab`) vẫn mở đúng chỗ
export type AnalyticsSection =
  | 'env'
  | 'forecast'
  | 'compare'
  | 'correlation'
  | 'birds'
  | 'verdicts'
  | 'reports'
  | 'control'
  | 'tuning'
  | 'energy'
  | 'overrides'
  | 'houses'
  | 'harvest'

// Khoảng thời gian của mục: env = 1 giờ…30 ngày (biểu đồ môi trường), common = 24 giờ…30 ngày, days = 7 / 30 ngày
// (số liệu theo ngày: đàn chim, tương quan); null = mục không dùng khoảng thời gian
export type SectionRangeKind = 'env' | 'common' | 'days' | null

export const RANGES_BY_KIND: Record<Exclude<SectionRangeKind, null>, readonly AnalyticsRange[]> = {
  env: ['1h', '6h', '24h', '7d', '30d'],
  common: ['24h', '7d', '30d'],
  days: ['7d', '30d'],
}

interface SectionDefinition {
  id: AnalyticsSection
  group: AnalyticsGroup
  label: string
  rangeKind: SectionRangeKind
  // Mục chỉ một số vai trò thấy (khớp quyền của backend)
  requires?: keyof SectionPermissions
}

// Quyền của người đang xem, lấy từ canPerform ở nơi gọi
export interface SectionPermissions {
  isExpert: boolean
  canViewReports: boolean
  canCompareHouses: boolean
  // Gợi ý hệ số (GET /analytics/control/suggestion): chủ trại, chuyên gia
  canViewSuggestion: boolean
}

// Thứ tự theo trang web: khung theo thời gian trước, phân tích sâu sau; mục mobile có thêm (Đàn chim, Kiểm chứng,
// Sản lượng, Điều khiển tay) đứng sau mục của web trong cùng nhóm
export const ANALYTICS_SECTIONS: readonly SectionDefinition[] = [
  { id: 'env', group: 'env', label: 'Theo thời gian', rangeKind: 'env' },
  { id: 'forecast', group: 'env', label: 'Dự báo', rangeKind: null },
  { id: 'compare', group: 'env', label: 'So sánh Zone', rangeKind: 'env' },
  { id: 'correlation', group: 'env', label: 'Tương quan', rangeKind: 'days' },
  { id: 'birds', group: 'env', label: 'Đàn chim', rangeKind: 'days' },
  { id: 'verdicts', group: 'ops', label: 'Kiểm chứng', rangeKind: null, requires: 'isExpert' },
  { id: 'reports', group: 'ops', label: 'Báo cáo sức khoẻ', rangeKind: null, requires: 'canViewReports' },
  { id: 'control', group: 'ops', label: 'Vận hành tự động', rangeKind: 'common' },
  // Mốc bảo trì và hệ số mờ đang chạy nằm trong thẻ Vận hành tự động như web; mục này là gợi ý hệ số
  { id: 'tuning', group: 'ops', label: 'Gợi ý hệ số', rangeKind: null, requires: 'canViewSuggestion' },
  { id: 'energy', group: 'ops', label: 'Điện năng', rangeKind: null },
  { id: 'overrides', group: 'ops', label: 'Điều khiển tay', rangeKind: null },
  { id: 'houses', group: 'houses', label: 'So sánh nhà', rangeKind: null, requires: 'canCompareHouses' },
  { id: 'harvest', group: 'houses', label: 'Sản lượng', rangeKind: null },
]

export const ANALYTICS_GROUPS: readonly AnalyticsGroup[] = ['env', 'ops', 'houses']

function findSection(id: AnalyticsSection): SectionDefinition {
  return ANALYTICS_SECTIONS.find(section => section.id === id) ?? ANALYTICS_SECTIONS[0]
}

export function isAnalyticsSection(value: unknown): value is AnalyticsSection {
  return ANALYTICS_SECTIONS.some(section => section.id === value)
}

function canSee(section: SectionDefinition, permissions: SectionPermissions): boolean {
  return !section.requires || permissions[section.requires]
}

// Mục người này thấy trong một nhóm, theo thứ tự hiển thị
export function getVisibleSections(group: AnalyticsGroup, permissions: SectionPermissions): SectionDefinition[] {
  return ANALYTICS_SECTIONS.filter(section => section.group === group && canSee(section, permissions))
}

export function getSectionGroup(id: AnalyticsSection): AnalyticsGroup {
  return findSection(id).group
}

export function getSectionRangeKind(id: AnalyticsSection): SectionRangeKind {
  return findSection(id).rangeKind
}

export function isSectionVisible(id: AnalyticsSection, permissions: SectionPermissions): boolean {
  return canSee(findSection(id), permissions)
}

// Mục mở khi chạm một nhóm: mục xem lần trước trong nhóm đó nếu còn thấy, không thì mục đầu
export function getGroupEntrySection(
  group: AnalyticsGroup,
  permissions: SectionPermissions,
  remembered: AnalyticsSection | undefined,
): AnalyticsSection {
  const visible = getVisibleSections(group, permissions)
  return visible.find(section => section.id === remembered)?.id ?? visible[0]?.id ?? 'env'
}

// Nhãn nhóm: kỹ thuật viên không có So sánh nhà nên nhóm thứ ba chỉ còn Sản lượng
export function getGroupLabel(group: AnalyticsGroup, permissions: SectionPermissions): string {
  if (group === 'env') return 'Môi trường'
  if (group === 'ops') return 'Thiết bị'
  return permissions.canCompareHouses ? 'So sánh nhà' : 'Sản lượng'
}

// Khoảng đang lưu không có trong mục thì dùng khoảng gần nhất mà mục có (1 giờ, 6 giờ → 24 giờ; 24 giờ → 7 ngày)
export function fitRangeToSection(range: AnalyticsRange, kind: SectionRangeKind): AnalyticsRange {
  if (kind === null) return range
  const options = RANGES_BY_KIND[kind]
  if (options.includes(range)) return range
  return options[0]
}
