import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { AlertsScope } from '@/hooks/alert/useAlertsScope'
import { alertApi } from '@/services/api/alert.api'
import { isInferredAlert, toVerdictQueryParams, uniqueById, type VerdictListFilter } from '@/utils/alertList.utils'

const PAGE_SIZE = 20
// Không có sự kiện socket khi cảnh báo đổi kết luận hay trạng thái nên tải lại định kỳ khi tab đang hiện, như phần "Đang hiệu lực"
const REFRESH_INTERVAL_MS = 30 * 1000

// Dữ liệu menu Cảnh báo của chuyên gia (như "Kiểm chứng cảnh báo" của web, EXPERT-FR-003): tab "Tất cả" có mọi cảnh báo của phạm vi
// (cả cảnh báo thiết bị — Report 3 §2.4: chuyên gia xem được, user 03/12/2026), tab theo kết luận chỉ cảnh báo suy luận; phạm vi farm /
// nhà / Zone, loại, mức — phân trang và lọc ở server (GET /alerts, houseId gồm cả các Zone của nhà); số "Chờ kiểm chứng" lấy từ meta.total
// của một lần tải 1 dòng cùng bộ lọc
export function useVerdictListData(scope: AlertsScope, isFocused: boolean, enabled: boolean) {
  const filter: VerdictListFilter = {
    farmId: scope.farmId,
    houseId: scope.house?._id ?? null,
    zoneId: scope.zoneId,
    // Tab theo kết luận chỉ có cảnh báo suy luận (verdict kèm loại khác thì backend 400): loại đã chọn khác thì bỏ qua
    type: scope.type && ((scope.verdict ?? 'any') === 'any' || isInferredAlert({ type: scope.type })) ? scope.type : null,
    level: scope.severity,
  }
  const verdict = scope.verdict ?? 'any'
  const isEnabled = enabled && scope.isReady
  const refetchInterval = isFocused ? REFRESH_INTERVAL_MS : false

  // Khoá bắt đầu bằng 'list' / 'counts' để invalidateAlertQueries đánh dấu cũ và tab tự tải lại khi đang hiện
  const listQuery = useInfiniteQuery({
    queryKey: ['alerts', 'list', 'verdict', verdict, filter],
    queryFn: ({ pageParam }) =>
      alertApi.list(toVerdictQueryParams(filter, verdict, pageParam, PAGE_SIZE)).then(response => ({
        items: response.data.data,
        total: response.data.meta?.total ?? 0,
      })),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => (pages.length * PAGE_SIZE < lastPage.total ? pages.length + 1 : undefined),
    enabled: isEnabled,
    refetchInterval,
  })
  const pendingQuery = useQuery({
    queryKey: ['alerts', 'counts', 'verdict-pending', filter],
    queryFn: () => alertApi.list(toVerdictQueryParams(filter, 'pending', 1, 1)).then(response => response.data.meta?.total ?? 0),
    enabled: isEnabled,
    refetchInterval,
  })

  return {
    filter,
    verdict,
    alerts: uniqueById(listQuery.data?.pages.flatMap(page => page.items) ?? []),
    // null: chưa có số (đang tải hoặc lỗi) — tab hiện không kèm số
    pendingCount: pendingQuery.data ?? null,
    hasFilter: Boolean(filter.type || filter.level || filter.zoneId),
    // Không tải được danh sách farm thì query không bao giờ chạy: báo lỗi, không quay khung xương mãi
    isListLoading: !scope.isFarmsError && (!scope.isReady || listQuery.isLoading),
    isListError: scope.isFarmsError || listQuery.isError,
    retryList: () => {
      if (scope.isFarmsError) return void scope.retryFarms()
      void listQuery.refetch()
      void pendingQuery.refetch()
    },
    hasNextPage: listQuery.hasNextPage,
    isFetchingNextPage: listQuery.isFetchingNextPage,
    fetchNextPage: () => void listQuery.fetchNextPage(),
  }
}
