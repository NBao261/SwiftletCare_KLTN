import type { ExpertQueueGroup, ExpertQueueKind } from '@/types'

// Một việc còn chờ: loại việc, id của thứ cần xử lý (cảnh báo, mục duyệt, báo cáo, ngày, nhà, hồ sơ…), farm và nhà của nó.
// Hồ sơ cấu hình, luật khuyến nghị thuộc cả farm nên houseId null
export interface PendingItem {
  kind: ExpertQueueKind
  refId: string
  farmId: string
  houseId: string | null
}

// Tổng việc của một phạm vi: theo loại, tổng, và các nhà còn việc
export interface PendingSummary {
  totalsByKind: Map<ExpertQueueKind, number>
  total: number
  // Số việc của từng nhà còn việc
  countsByHouse: Map<string, number>
  // Việc thuộc cả farm (hồ sơ, luật)
  farmLevelCount: number
}

// Phạm vi đang xem: một farm, một nhà, hoặc chỉ việc cấp farm; bỏ trống là mọi farm
export interface PendingScope {
  farmId?: string | null
  houseId?: string | null
  // true: chỉ việc thuộc cả farm (chip "Trang trại")
  isFarmLevel?: boolean
}

// Thứ tự loại việc trên Trang chủ: việc có hạn trước (cảnh báo), rồi duyệt, đề xuất, kết luận
export const PENDING_KIND_ORDER: readonly ExpertQueueKind[] = [
  'alert_verdict',
  'parameter_review',
  'coefficient_proposal',
  'weather_proposal',
  'profile_draft',
  'recommendation_rule',
  'report_conclusion',
  'disagreeing_day',
  'season_conclusion',
]

// Nhóm việc trên bàn làm việc của chuyên gia (user, 01/12/2026): gom theo tính chất hành động thay cho mỗi loại một khung
export type QueueGroupId = 'config_review' | 'algorithm_tuning' | 'periodic_closing'

export interface QueueGroupDefinition {
  id: QueueGroupId
  // Câu tiếng Việt, màn dịch bằng t()
  title: string
  kinds: readonly ExpertQueueKind[]
}

// Cảnh báo chờ kết luận không vào nhóm nào: Trang chủ vẽ riêng ở khung trên cùng
export const QUEUE_GROUPS: readonly QueueGroupDefinition[] = [
  { id: 'config_review', title: 'Cần duyệt cấu hình', kinds: ['parameter_review', 'profile_draft', 'recommendation_rule'] },
  { id: 'algorithm_tuning', title: 'Tinh chỉnh thuật toán', kinds: ['coefficient_proposal', 'weather_proposal'] },
  {
    id: 'periodic_closing',
    title: 'Chốt số liệu định kỳ',
    kinds: ['report_conclusion', 'disagreeing_day', 'season_conclusion'],
  },
]

// Ô số "Cần duyệt" và "Cần chốt số liệu" ở Trang chủ chuyên gia, và màn Việc chờ lọc theo ô đó (tham số group, user 02/12/2026):
// cần duyệt gồm duyệt cấu hình và tinh chỉnh thuật toán (đều là duyệt đề xuất của chủ trại), cần chốt là chốt số liệu định kỳ
export type QueueGroupFilter = 'approve' | 'closing'

export const QUEUE_GROUP_FILTERS: Record<QueueGroupFilter, readonly QueueGroupId[]> = {
  approve: ['config_review', 'algorithm_tuning'],
  closing: ['periodic_closing'],
}

export function parseQueueGroupFilter(value: string | undefined): QueueGroupFilter | null {
  return value === 'approve' || value === 'closing' ? value : null
}

// Mọi loại việc của các nhóm
export function getKindsOfGroups(groupIds: readonly QueueGroupId[]): ExpertQueueKind[] {
  return QUEUE_GROUPS.filter(group => groupIds.includes(group.id)).flatMap(group => [...group.kinds])
}

// Nhóm của một loại việc; cảnh báo chờ kết luận không thuộc nhóm nào
export function getQueueGroupOf(kind: ExpertQueueKind): QueueGroupDefinition | undefined {
  return QUEUE_GROUPS.find(group => group.kinds.includes(kind))
}

// Loại việc thuộc cả farm, không gắn nhà
const FARM_LEVEL_KINDS: ReadonlySet<ExpertQueueKind> = new Set(['profile_draft', 'recommendation_rule'])

export function isFarmLevelKind(kind: ExpertQueueKind): boolean {
  return FARM_LEVEL_KINDS.has(kind)
}

// Việc có nằm trong phạm vi đang xem không
export function isInScope(item: PendingItem, scope: PendingScope): boolean {
  if (scope.farmId && item.farmId !== scope.farmId) return false
  if (scope.isFarmLevel) return item.houseId === null
  if (scope.houseId) return item.houseId === scope.houseId
  return true
}

// Việc của nhóm chỉ có trong hàng việc chờ (đề xuất luật thời tiết, mùa vụ, hồ sơ, luật): hàng việc chờ chỉ trả 5 việc đầu mỗi nhóm,
// nên các việc này dùng để biết nhà; tổng số của nhóm lấy từ group.total (summarizePending)
export function queueGroupsToItems(
  farmId: string,
  groups: readonly ExpertQueueGroup[],
  kinds: readonly ExpertQueueKind[],
  houseIdByName: ReadonlyMap<string, string>,
): PendingItem[] {
  const items: PendingItem[] = []
  for (const group of groups) {
    if (!kinds.includes(group.kind)) continue
    for (const item of group.items) {
      let houseId: string | null = null
      // Đề xuất luật thời tiết: id của việc là id nhà
      if (group.kind === 'weather_proposal') houseId = item.id
      else if (!isFarmLevelKind(group.kind) && item.house_name) houseId = houseIdByName.get(item.house_name) ?? null
      items.push({ kind: group.kind, refId: item.id, farmId, houseId })
    }
  }
  return items
}

// Tổng việc của một phạm vi. Xem cả farm hoặc mọi farm thì số của một loại là số lớn hơn giữa số việc đã tải và group.total của
// hàng việc chờ (danh sách có thể bị cắt: cảnh báo tối đa 50 mỗi farm, hàng việc chờ 5 việc mỗi nhóm); xem một nhà thì đếm việc đã tải
export function summarizePending(
  items: readonly PendingItem[],
  queueGroupsByFarmId: ReadonlyMap<string, readonly ExpertQueueGroup[]>,
  scope: PendingScope = {},
): PendingSummary {
  const totalsByKind = new Map<ExpertQueueKind, number>()
  const countsByHouse = new Map<string, number>()
  let farmLevelCount = 0
  for (const item of items) {
    if (!isInScope(item, scope)) continue
    totalsByKind.set(item.kind, (totalsByKind.get(item.kind) ?? 0) + 1)
    if (item.houseId) countsByHouse.set(item.houseId, (countsByHouse.get(item.houseId) ?? 0) + 1)
    else farmLevelCount += 1
  }
  if (!scope.houseId && !scope.isFarmLevel) {
    // Cộng group.total theo từng farm trong phạm vi rồi so với số đã tải
    const reportedByKind = new Map<ExpertQueueKind, number>()
    for (const [farmId, groups] of queueGroupsByFarmId) {
      if (scope.farmId && farmId !== scope.farmId) continue
      for (const group of groups) reportedByKind.set(group.kind, (reportedByKind.get(group.kind) ?? 0) + group.total)
    }
    for (const [kind, reported] of reportedByKind) {
      const loaded = totalsByKind.get(kind) ?? 0
      if (reported > loaded) totalsByKind.set(kind, reported)
    }
  }
  let total = 0
  for (const count of totalsByKind.values()) total += count
  return { totalsByKind, total, countsByHouse, farmLevelCount }
}

// Số việc theo nhà rồi theo loại, cho thẻ nhà ở tab Trang trại; một lần duyệt qua danh sách
export function countByHouseAndKind(
  items: readonly PendingItem[],
  scope: PendingScope = {},
): Map<string, Map<ExpertQueueKind, number>> {
  const counts = new Map<string, Map<ExpertQueueKind, number>>()
  for (const item of items) {
    if (!item.houseId || !isInScope(item, scope)) continue
    const byKind = counts.get(item.houseId) ?? new Map<ExpertQueueKind, number>()
    byKind.set(item.kind, (byKind.get(item.kind) ?? 0) + 1)
    counts.set(item.houseId, byKind)
  }
  return counts
}

// Id của mọi thứ còn chờ: thông báo trỏ tới id này là "Cần xử lý"
export function collectPendingRefIds(items: readonly PendingItem[]): Set<string> {
  return new Set(items.map(item => item.refId))
}

// Nhà xếp cho người quản lý nhiều nhà: nhà còn việc trước, nhiều việc trước; cùng số thì giữ thứ tự cũ (sort ổn định)
export function sortByPendingCount<Item>(
  houses: readonly Item[],
  getHouseId: (house: Item) => string,
  countsByHouse: ReadonlyMap<string, number>,
): Item[] {
  return [...houses].sort(
    (first, second) => (countsByHouse.get(getHouseId(second)) ?? 0) - (countsByHouse.get(getHouseId(first)) ?? 0),
  )
}

// Số trên huy hiệu: quá 99 thì "99+", 0 thì không hiện
export function formatBadgeCount(count: number): string | null {
  if (count <= 0) return null
  return count > 99 ? '99+' : String(count)
}

// Số nhà cần xử lý của một farm (chip farm ở tab Trang trại của chuyên gia, user 01/12/2026): nhà còn cảnh báo đang mở hoặc còn việc
// chờ chuyên gia; mỗi nhà tính một lần dù có cả hai
export function countHousesNeedingAction(
  houseIds: readonly string[],
  getOpenAlertCount: (houseId: string) => number,
  pendingCountsByHouse: ReadonlyMap<string, number>,
): number {
  return houseIds.filter(houseId => getOpenAlertCount(houseId) > 0 || (pendingCountsByHouse.get(houseId) ?? 0) > 0).length
}
