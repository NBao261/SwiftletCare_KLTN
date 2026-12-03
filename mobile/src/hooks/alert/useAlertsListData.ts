import { useAlertLevelCounts } from '@/hooks/alert/useAlertLevelCounts'
import type { useAlertsScope } from '@/hooks/alert/useAlertsScope'
import { usePagedAlertList } from '@/hooks/alert/usePagedAlertList'
import { getAlertTabStatuses, isLiveAlertTab, uniqueById } from '@/utils/alertList.utils'
import { SEVERITY_LEVELS } from '@/utils/severity.utils'

// Không có sự kiện socket khi cảnh báo đổi trạng thái nên các tab còn cảnh báo hiệu lực tải lại định kỳ khi tab đang hiện
const ACTIVE_REFRESH_INTERVAL_MS = 30 * 1000

type AlertsScope = ReturnType<typeof useAlertsScope>

// Dữ liệu danh sách của tab Cảnh báo theo phạm vi, tab trạng thái và bộ lọc đang chọn, như trang Cảnh báo của web: phân trang và lọc
// ở server (farm, nhà gồm cả tầng, tầng, loại, phán quyết, mức); số theo mức cho dải tóm tắt và số "Chờ xác nhận" trên tab lấy từ
// meta.total
export function useAlertsListData(scope: AlertsScope, isFocused: boolean) {
  const statuses = getAlertTabStatuses(scope.statusTab)
  const serverFilter = {
    farmId: scope.farmId,
    houseId: scope.house?._id ?? null,
    zoneId: scope.zoneId,
    type: scope.type,
    verdict: scope.verdict,
  }
  // Tab vẫn sống khi chuyển tab khác: chỉ tải lại định kỳ khi đang hiện
  const pollInterval = isFocused ? ACTIVE_REFRESH_INTERVAL_MS : false
  const liveInterval = isLiveAlertTab(scope.statusTab) ? pollInterval : false
  const enabled = scope.isReady
  const pagedQuery = usePagedAlertList({
    statuses,
    filter: serverFilter,
    level: scope.severity,
    enabled,
    refetchInterval: liveInterval,
  })
  const levelCountsQuery = useAlertLevelCounts({ statuses, filter: serverFilter, enabled, refetchInterval: liveInterval })
  // Số "Chờ xác nhận" ghi trên tab theo đúng phạm vi và bộ lọc đang chọn, như web
  const pendingCountsQuery = useAlertLevelCounts({
    statuses: ['ACTIVE'],
    filter: serverFilter,
    enabled,
    refetchInterval: pollInterval,
  })
  const pendingCounts = pendingCountsQuery.data
  const pendingTotal = pendingCounts ? SEVERITY_LEVELS.reduce((total, level) => total + pendingCounts[level], 0) : null
  // Không tải được danh sách farm thì query cảnh báo không bao giờ chạy: báo lỗi, không quay khung xương mãi
  const isListLoading = !scope.isFarmsError && (!scope.isReady || pagedQuery.isLoading)
  const isListError = scope.isFarmsError || pagedQuery.isError
  const retryList = () => {
    // Tải được farm thì query cảnh báo tự chạy
    if (scope.isFarmsError) return void scope.retryFarms()
    void pagedQuery.refetch()
    void levelCountsQuery.refetch()
  }

  return {
    alerts: uniqueById(pagedQuery.data?.pages.flatMap(page => page.items) ?? []),
    counts: levelCountsQuery.data ?? null,
    pendingTotal,
    isListLoading,
    isListError,
    // Dải mức: không tải được số thì vẫn hiện "_", không quay khung xương mãi
    isCountsError: levelCountsQuery.isError,
    retryList,
    hasNextPage: pagedQuery.hasNextPage,
    isFetchingNextPage: pagedQuery.isFetchingNextPage,
    fetchNextPage: () => void pagedQuery.fetchNextPage(),
  }
}
