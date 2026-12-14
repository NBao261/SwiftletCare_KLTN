import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { PlusIcon } from 'phosphor-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { ExpertWorkOrdersScreen } from '@/components/work-order/ExpertWorkOrdersScreen'
import { OpsMetricsCard } from '@/components/work-order/OpsMetricsCard'
import { refetchVisibleQueries } from '@/config/queryClient'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { TechnicianWorkScreen } from '@/components/work-order/TechnicianWorkScreen'
import { WorkOrderActionSheets } from '@/components/work-order/WorkOrderActionSheets'
import { WorkOrderCreateSheet, type WorkOrderCreatePrefill } from '@/components/work-order/WorkOrderCreateSheet'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { IconButton } from '@/components/ui/icon-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Text } from '@/components/ui/text'
import { Toast } from '@/components/ui/toast'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useAllHouses } from '@/hooks/farm/useAllHouses'
import { useCurrentFarm } from '@/hooks/farm/useCurrentFarm'
import { useOrderedHouses } from '@/hooks/farm/useOrderedHouses'
import { useRememberFarmChoice } from '@/hooks/farm/useRememberFarmChoice'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useToastMessage } from '@/hooks/ui/useToastMessage'
import { useWorkOrderActionFlow } from '@/hooks/work-order/useWorkOrderActionFlow'
import { useWorkOrderActor } from '@/hooks/work-order/useWorkOrderActor'
import { useWorkOrderCount } from '@/hooks/work-order/useWorkOrderCount'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { useAuthStore } from '@/stores/authStore'
import type { WorkOrder } from '@/types'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'
import {
  PRIMARY_WORK_ORDER_ACTIONS,
  WORK_ORDER_STATUS_FILTERS,
  getStatusFilterQuery,
  getWorkOrderActions,
  type WorkOrderAction,
  type WorkOrderActor,
  type WorkOrderStatusFilter,
} from '@/utils/workOrder.utils'

const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 96

// Tên tab trạng thái, cùng web
const STATUS_FILTER_LABELS: Record<WorkOrderStatusFilter, string> = {
  open: 'Chưa đóng',
  OPEN: 'Chưa bắt đầu',
  IN_PROGRESS: 'Đang làm',
  WAITING_PARTS: 'Chờ thiết bị thay',
  VERIFYING: 'Đang kiểm dữ liệu',
  AWAITING_APPROVAL: 'Chờ duyệt',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
  all: 'Tất cả',
}

// Lời giải thích cuối trang theo người xem, cùng web
const HELP_TEXT: Record<WorkOrderActor, string> = {
  owner:
    'Việc sửa chữa và bảo trì tại nhà yến: tạo tự động từ cảnh báo thiết bị, kế hoạch bảo trì đến hạn hoặc do bạn tạo; bạn duyệt sau khi kỹ thuật viên báo xong.',
  technician:
    'Việc sửa chữa và bảo trì ở các nhà bạn được giao: bấm Bắt đầu làm khi tới nơi, làm danh sách kiểm nếu có, rồi bấm Báo xong kèm nguyên nhân, việc đã làm và tối đa 5 ảnh. Chủ trại duyệt sau khi số liệu ổn định.',
  reader: 'Việc sửa chữa và bảo trì tại nhà yến và tình trạng xử lý; chủ trại duyệt, mở lại, huỷ hoặc giao lại.',
}

/** Phiếu công việc (OPS-FR-001…004, G-21), như trang Phiếu công việc của web: hàng lọc Trang trại ▾ · Nhà ▾ (có Tất cả nhà), các tab
 * trạng thái (Chưa đóng mặc định, Chờ duyệt kèm số phiếu với chủ trại), kỹ thuật viên có "Chỉ phiếu giao cho tôi" (bật sẵn). Mỗi
 * phiếu có nút việc chính (bắt đầu, báo xong, duyệt) và nút ⋯ (mở lại, giao lại, huỷ); chủ trại có nút + tạo phiếu cho nhà đang lọc,
 * ẩn khi xem tất cả nhà (mở từ cảnh báo thì có tham số create, houseId, alertId, title để mở sẵn sheet). Màn riêng ở stack gốc, ngoài các tab */
function WorkOrdersOperationsScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const queryClient = useQueryClient()
  const goBack = useGoBackOrHome()
  const toast = useToastMessage()
  const user = useAuthStore(state => state.user)
  const actor = useWorkOrderActor()
  // farmId: mở sẵn trang trại; allFarms '1': mở ở "Tất cả trang trại" · "Tất cả nhà" (ô Phiếu công việc ở Trang chủ đếm mọi farm)
  const params = useLocalSearchParams<{
    create?: string
    farmId?: string
    allFarms?: string
    houseId?: string
    alertId?: string
    title?: string
  }>()
  const canView = canPerform(user, 'viewWorkOrders')
  const canCreate = canPerform(user, 'createWorkOrder')
  const canViewMetrics = canPerform(user, 'viewOpsMetrics')
  // Trang trại chọn trên hàng lọc; null là tất cả trang trại. Khởi đầu theo link (allFarms rồi farmId), chọn trên hàng lọc thì thắng
  const [pickedFarmId, setPickedFarmId] = useState<string | null | undefined>(
    params.allFarms === '1' ? null : params.farmId || undefined,
  )
  const farmQuery = useCurrentFarm(pickedFarmId ?? undefined)
  // Chỉ một farm thì "tất cả trang trại" chính là farm đó
  const isAllFarms = pickedFarmId === null && farmQuery.hasMultipleFarms
  const farm = isAllFarms ? null : farmQuery.farm
  const hasFarm = farmQuery.farms.length > 0
  const { rememberFarm } = useRememberFarmChoice()
  const houses = useOrderedHouses(farm?._id ?? '').houses
  // Tên nhà và farm của mọi farm cho dòng phiếu khi xem tất cả trang trại (dùng chung cache nhà)
  const allHouses = useAllHouses().houses
  // Nhà đang lọc; null là tất cả nhà của trang trại (như web, phiếu lọc tới nhà là tuỳ chọn). Trang trại chỉ có một nhà thì
  // "tất cả nhà" chính là nhà đó: chọn luôn để nút + tạo phiếu hiện ngay
  // Mở từ "Xem tất cả" ở màn nhà (farmId, houseId) thì lọc sẵn nhà đó; mở để tạo phiếu (create) thì houseId chỉ là nhà của sheet
  const [pickedHouseId, setPickedHouseId] = useState<string | null>(params.create === '1' ? null : params.houseId || null)
  const house = houses.find(item => item._id === pickedHouseId) ?? (houses.length === 1 ? houses[0] : null)
  const [statusFilter, setStatusFilter] = useState<WorkOrderStatusFilter>('open')
  // Kỹ thuật viên mặc định chỉ xem phiếu giao cho mình (backend assigneeId=me), như web
  const [isOnlyMine, setOnlyMine] = useState(true)
  const isMineFilterOn = actor === 'technician' && isOnlyMine
  // Mỗi lần mở sheet một key mới để form bắt đầu trống; mở từ cảnh báo thì sheet mở sẵn cho nhà của cảnh báo với dữ liệu điền trước
  const [createSheet, setCreateSheet] = useState<{ key: number; houseId: string; prefill: WorkOrderCreatePrefill } | null>(() =>
    params.create === '1' && canCreate && params.houseId
      ? { key: 1, houseId: params.houseId, prefill: { alertId: params.alertId, title: params.title } }
      : null,
  )
  const [isRefreshing, setRefreshing] = useState(false)
  const flow = useWorkOrderActionFlow(toast.show)
  const scopeQuery = house ? { houseId: house._id } : farm ? { farmId: farm._id } : {}
  const workOrdersQuery = useWorkOrders(
    { ...scopeQuery, ...getStatusFilterQuery(statusFilter), assigneeId: isMineFilterOn ? 'me' : undefined },
    canView && hasFarm,
  )
  // Số phiếu chờ duyệt ghi trên tab (chỉ chủ trại duyệt)
  const awaitingQuery = useWorkOrderCount({ ...scopeQuery, status: 'AWAITING_APPROVAL' }, actor === 'owner' && hasFarm)
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []
  const farmNameById = new Map(farmQuery.farms.map(item => [item._id, item.name]))
  // Xem tất cả trang trại thì dòng phiếu ghi cả farm, vì hai farm có thể có nhà trùng tên
  const houseNameById = new Map(
    (isAllFarms ? allHouses : houses).map(item => [
      item._id,
      isAllFarms ? `${farmNameById.get(item.farm_id) ?? '_'} · ${item.name}` : item.name,
    ]),
  )

  if (!canView) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

  const openDetail = (workOrder: WorkOrder, action?: WorkOrderAction) =>
    router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: workOrder._id, action } })

  // Báo xong cần ảnh cũ và checklist của phiếu (danh sách không kèm): mở chi tiết với sẵn bảng báo xong
  const runAction = (action: WorkOrderAction, workOrder: WorkOrder) => {
    if (action === 'done') openDetail(workOrder, 'done')
    else flow.request(action, workOrder)
  }

  const emptyText = isMineFilterOn
    ? t('Không có phiếu nào giao cho bạn. Tắt "Chỉ phiếu giao cho tôi" để xem cả phiếu chưa giao ở các nhà bạn được giao.')
    : actor === 'owner'
      ? t('Phiếu công việc được tạo tự động khi có cảnh báo thiết bị cần tới nhà hoặc kế hoạch bảo trì đến hạn, hoặc do bạn tạo.')
      : t(
          'Phiếu công việc được tạo tự động khi có cảnh báo thiết bị cần tới nhà hoặc kế hoạch bảo trì đến hạn, hoặc do chủ trại tạo.',
        )

  const renderList = () => {
    if (workOrdersQuery.isLoading) {
      return Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <Skeleton
          key={index}
          width="100%"
          height={ROW_SKELETON_HEIGHT}
          radius={Radius.md}
          color={palette.surfaceStrong}
          delayMs={index * 75}
        />
      ))
    }
    if (workOrdersQuery.isError) {
      return (
        <EmptyState
          message={t('Không tải được phiếu công việc')}
          actionLabel={t('Thử lại')}
          onAction={() => workOrdersQuery.refetch()}
        />
      )
    }
    if (workOrders.length === 0) {
      return (
        <View style={styles.empty}>
          <Text variant="body" weight="semiBold">
            {t('Không có phiếu công việc nào')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {emptyText}
          </Text>
        </View>
      )
    }
    return workOrders.map((workOrder, index) => {
      const actions = getWorkOrderActions(workOrder, actor)
      const primaryAction = actions.find(action => PRIMARY_WORK_ORDER_ACTIONS.includes(action)) ?? null
      const menuActions = actions.filter(action => action !== primaryAction)
      return (
        <WorkOrderRow
          key={workOrder._id}
          workOrder={workOrder}
          houseName={houseNameById.get(workOrder.house_id) ?? '_'}
          hasDivider={index < workOrders.length - 1}
          onPress={() => openDetail(workOrder)}
          primaryAction={primaryAction}
          onPrimaryAction={primaryAction ? () => runAction(primaryAction, workOrder) : undefined}
          isPrimaryPending={primaryAction ? flow.isPending(primaryAction) : false}
          onOpenMenu={menuActions.length > 0 ? () => flow.openMenu(workOrder, menuActions) : undefined}
        />
      )
    })
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!hasFarm) {
      return <EmptyState message={actor === 'technician' ? t('Bạn chưa được giao nhà nào') : t('Bạn chưa có trang trại nào')} />
    }
    return (
      <>
        <FarmHouseFilterBar
          farms={farmQuery.farms}
          farm={farm}
          onSelectFarm={farmId => {
            setPickedHouseId(null)
            setPickedFarmId(farmId)
            rememberFarm(farmId)
          }}
          houses={houses}
          house={house}
          onSelectHouse={setPickedHouseId}
          allHouses={{ label: t('Tất cả nhà'), onSelect: () => setPickedHouseId(null) }}
          allFarms={
            farmQuery.hasMultipleFarms
              ? {
                  label: t('Tất cả trang trại'),
                  onSelect: () => {
                    setPickedHouseId(null)
                    setPickedFarmId(null)
                  },
                }
              : undefined
          }
        />
        {/* MTTA, MTTR của farm và nhà đang lọc (OPS-FR-009), như thẻ Xử lý sự cố của web */}
        {canViewMetrics && <OpsMetricsCard farmId={farm?._id ?? null} houseId={house?._id ?? null} />}
        <Card>
          <ChoiceChips
            placement="card"
            options={WORK_ORDER_STATUS_FILTERS.map(id => {
              const label = t(STATUS_FILTER_LABELS[id])
              const awaiting = awaitingQuery.data ?? 0
              return { id, label: id === 'AWAITING_APPROVAL' && awaiting > 0 ? `${label} (${awaiting})` : label }
            })}
            selectedId={statusFilter}
            onSelect={setStatusFilter}
            accessibilityLabel={t('Lọc trạng thái')}
          />
          {actor === 'technician' && (
            <View style={styles.mineRow}>
              <Text variant="small" weight="semiBold" style={styles.flex}>
                {t('Chỉ phiếu giao cho tôi')}
              </Text>
              <Switch value={isOnlyMine} onValueChange={setOnlyMine} accessibilityLabel={t('Chỉ phiếu giao cho tôi')} />
            </View>
          )}
          {/* Như web: tạo phiếu cần một nhà, đang xem tất cả nhà thì nhắc chọn nhà (nút + ở tiêu đề hiện khi đã chọn) */}
          {canCreate && !house && (
            <Text variant="small" color={palette.textSecondary}>
              {t('Chọn một nhà ở hàng lọc để tạo phiếu công việc')}
            </Text>
          )}
          <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderList()}</View>
        </Card>
        {workOrdersQuery.hasNextPage && (
          <Button
            variant="link"
            label={t('Xem thêm')}
            onPress={() => workOrdersQuery.fetchNextPage()}
            loading={workOrdersQuery.isFetchingNextPage}
            style={styles.more}
          />
        )}
        <Text variant="small" color={palette.textSecondary}>
          {t(HELP_TEXT[actor])}
        </Text>
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader
        title={t('Phiếu công việc')}
        onBack={goBack}
        right={
          // Như web, phiếu tạo cho nhà đang lọc: đang xem "Tất cả nhà" thì ẩn nút
          canCreate && house ? (
            <IconButton
              icon={PlusIcon}
              label={t('Tạo phiếu công việc cho {house}', { house: house.name })}
              onPress={() => setCreateSheet(current => ({ key: (current?.key ?? 0) + 1, houseId: house._id, prefill: {} }))}
            />
          ) : undefined
        }
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.lg }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={palette.textSecondary}
            colors={[palette.text]}
          />
        }
      >
        {renderBody()}
      </ScrollView>
      {createSheet && (
        <WorkOrderCreateSheet
          key={createSheet.key}
          visible
          houseId={createSheet.houseId}
          prefill={createSheet.prefill}
          onClose={() => setCreateSheet(null)}
          onCreated={workOrder => {
            setCreateSheet(null)
            openDetail(workOrder)
          }}
        />
      )}
      <WorkOrderActionSheets flow={flow} />
      {toast.message && <Toast message={toast.message} bottomOffset={insets.bottom + Spacing.lg} />}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  flex: { flex: 1 },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  list: { borderTopWidth: BorderWidth.hairline },
  empty: { gap: Spacing.xs, paddingVertical: Spacing.lg },
  more: { alignSelf: 'center' },
})

/** Chuyên gia mở màn riêng theo nghiệp vụ của mình (ExpertWorkOrdersScreen); chủ trại và kỹ thuật viên mở màn trên */
export default function WorkOrdersScreen() {
  const user = useAuthStore(state => state.user)
  if (canPerform(user, 'viewExpertQueue')) return <ExpertWorkOrdersScreen />
  // Kỹ thuật viên: màn Công việc của mình (cùng màn với tab Công việc, có nút ‹) để link cũ từ thông báo, Trang chủ tới đúng chỗ
  if (canPerform(user, 'viewTechnicianWork')) return <TechnicianWorkScreen isStacked />
  return <WorkOrdersOperationsScreen />
}
