import { useAllFarmsPendingVerdicts } from '@/hooks/alert/useAllFarmsPendingVerdicts'
import { useFarmsPendingWork } from '@/hooks/analytics/useFarmsPendingWork'
import { useExpertQueues } from '@/hooks/expert-activity/useExpertQueues'
import { useFarmsPendingDecisions } from '@/hooks/expert-activity/useFarmsPendingDecisions'
import { useFarms } from '@/hooks/farm/useFarms'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { useAuthStore } from '@/stores/authStore'
import type { ExpertQueueGroup, ExpertQueueKind } from '@/types'
import { getDisagreementWindow } from '@/utils/expertQueue.utils'
import { canPerform } from '@/utils/permission.utils'
import {
  collectPendingRefIds,
  queueGroupsToItems,
  summarizePending,
  type PendingItem,
  type PendingScope,
  type PendingSummary,
} from '@/utils/pendingWork.utils'
import { getVietnamDate } from '@/utils/date.utils'

// Nhóm chỉ có trong hàng việc chờ (không có danh sách riêng tải đủ)
const QUEUE_ONLY_KINDS: readonly ExpertQueueKind[] = [
  'weather_proposal',
  'season_conclusion',
  'profile_draft',
  'recommendation_rule',
]

export interface PendingWork {
  items: PendingItem[]
  queueGroupsByFarmId: ReadonlyMap<string, readonly ExpertQueueGroup[]>
  // Tổng của một phạm vi (một farm, một nhà, việc cấp farm); bỏ trống là mọi farm
  summarize: (scope?: PendingScope) => PendingSummary
  // Id của mọi thứ còn chờ, để thông báo trỏ tới nó hiện "Cần xử lý"
  pendingRefIds: Set<string>
  // Loại việc mà danh sách đã tải chưa đủ (hàng việc chờ chỉ trả 5 việc đầu mỗi nhóm, cảnh báo tối đa 50 mỗi farm): với loại này
  // không biết chắc một việc đã xong hay chưa, nên chuông không ghi "Đã xử lý"
  partialKinds: Set<ExpertQueueKind>
  isLoading: boolean
  isError: boolean
  refetch: () => Promise<unknown>
}

// Nguồn đếm việc chờ chuyên gia dùng chung cho thanh tab, Trang chủ, tab Trang trại, Cài đặt nhà và chuông, nên số ở mọi nơi khớp
// nhau: gộp các danh sách đã có (cảnh báo chờ kết luận, thay đổi chờ duyệt, gợi ý hệ số, báo cáo chờ kết luận, ngày lệch, hàng việc
// chờ) của mọi farm người dùng thuộc về, cùng khoá cache với các màn đó nên không gọi thêm API. Role khác chuyên gia: tắt, trả rỗng
export function usePendingWork(): PendingWork {
  const user = useAuthStore(state => state.user)
  const enabled = canPerform(user, 'viewExpertQueue')
  const farmsQuery = useFarms()
  const farmIds = enabled ? (farmsQuery.data?.data ?? []).map(farm => farm._id) : []
  const window = getDisagreementWindow(getVietnamDate())
  const verdicts = useAllFarmsPendingVerdicts(farmIds, enabled)
  const decisions = useFarmsPendingDecisions(farmIds, enabled)
  const work = useFarmsPendingWork(farmIds, window.from, window.to, enabled)
  const queues = useExpertQueues(farmIds, enabled)
  const directory = useZoneDirectory()

  const houseOfZone = (zoneId?: string | null): string | null =>
    (zoneId ? directory.zoneById.get(zoneId)?.house_id : undefined) ?? null
  const farmOfHouse = (houseId: string): string => directory.houseById.get(houseId)?.farm_id ?? ''

  const items: PendingItem[] = []
  for (const alert of verdicts.data?.alerts ?? []) {
    items.push({
      kind: 'alert_verdict',
      refId: alert._id,
      farmId: alert.farm_id,
      houseId: alert.house_id ?? houseOfZone(alert.zone_id),
    })
  }
  for (const review of decisions.reviews) {
    items.push({
      kind: 'parameter_review',
      refId: review._id,
      farmId: review.farm_id,
      houseId: review.house_id ?? houseOfZone(review.zone_id),
    })
  }
  for (const proposal of decisions.proposals) {
    items.push({
      kind: 'coefficient_proposal',
      refId: proposal._id,
      farmId: proposal.farm_id,
      houseId: houseOfZone(proposal.zone_id),
    })
  }
  for (const report of work.reports) {
    items.push({ kind: 'report_conclusion', refId: report._id, farmId: report.farm_id, houseId: report.house_id })
  }
  for (const day of work.days) {
    items.push({ kind: 'disagreeing_day', refId: day.day_id, farmId: farmOfHouse(day.house_id), houseId: day.house_id })
  }
  for (const [farmId, groups] of queues.groupsByFarmId) {
    // Tên nhà không trùng trong một farm nên tra nhà theo tên trong đúng farm đó
    const houseIdByName = new Map(
      [...directory.houseById.values()].filter(house => house.farm_id === farmId).map(house => [house.name, house._id]),
    )
    items.push(...queueGroupsToItems(farmId, groups, QUEUE_ONLY_KINDS, houseIdByName))
  }

  const partialKinds = new Set<ExpertQueueKind>()
  for (const groups of queues.groupsByFarmId.values()) {
    for (const group of groups) {
      if (QUEUE_ONLY_KINDS.includes(group.kind) && group.total > group.items.length) partialKinds.add(group.kind)
    }
  }
  if (verdicts.data && verdicts.data.total > verdicts.data.alerts.length) partialKinds.add('alert_verdict')

  return {
    items,
    partialKinds,
    queueGroupsByFarmId: queues.groupsByFarmId,
    summarize: scope => summarizePending(items, queues.groupsByFarmId, scope),
    pendingRefIds: collectPendingRefIds(items),
    isLoading: enabled && (farmsQuery.isLoading || verdicts.isLoading || queues.isLoading),
    isError: enabled && (verdicts.isError || queues.isError),
    refetch: () => Promise.all([verdicts.refetch(), decisions.refetchReviews(), decisions.refetchProposals(), queues.refetch()]),
  }
}
