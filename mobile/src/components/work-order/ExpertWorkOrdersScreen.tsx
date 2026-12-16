import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useQueryClient } from '@tanstack/react-query'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { FarmHouseFilterBar } from '@/components/farm/FarmHouseFilterBar'
import { AppHeader } from '@/components/layout/AppHeader'
import { OpsMetricsCard } from '@/components/work-order/OpsMetricsCard'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useFarmHouseFilter } from '@/hooks/farm/useFarmHouseFilter'
import { useGoBackOrHome } from '@/hooks/navigation/useGoBackOrHome'
import { useLanguage } from '@/hooks/i18n/useLanguage'
import { usePalette } from '@/hooks/theme/usePalette'
import { useLoadAllPages } from '@/hooks/ui/useLoadAllPages'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { useAuthStore } from '@/stores/authStore'
import { refetchVisibleQueries } from '@/config/queryClient'
import { canPerform } from '@/utils/permission.utils'
import { t } from '@/utils/i18n.utils'
import {
  getStatusFilterQuery,
  WORK_ORDER_STATUS_FILTER_LABELS,
  WORK_ORDER_STATUS_FILTERS,
  type WorkOrderStatusFilter,
} from '@/utils/workOrder.utils'

const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 72

/** Phiếu công việc của chuyên gia (OPS-FR-001…004), màn riêng theo nghiệp vụ: chuyên gia chỉ xem phiếu của cả farm để theo dõi việc
 * đã tới nhà sau kết luận của mình; không mở, duyệt hay giao phiếu. Như web: hàng lọc Trang trại ▾ · Nhà ▾, thẻ
 * Xử lý sự cố (MTTA, MTTR, bảo trì đúng hạn — OPS-FR-009) và lọc theo từng trạng thái phiếu. Chủ trại và kỹ thuật viên dùng màn
 * của route (app/work-orders) */
export function ExpertWorkOrdersScreen() {
  const palette = usePalette()
  const language = useLanguage()
  const insets = useSafeAreaInsets()
  const goBack = useGoBackOrHome()
  const user = useAuthStore(state => state.user)
  const canView = canPerform(user, 'viewWorkOrders')
  const queryClient = useQueryClient()
  const params = useLocalSearchParams<{ farmId?: string }>()
  const { farmQuery, farm, house, hasFarm, scope, getHouseName, filterBarProps } = useFarmHouseFilter({
    farmId: params.farmId,
    allowsAllFarms: true,
  })
  const [filter, setFilter] = useState<WorkOrderStatusFilter>('open')
  const [isRefreshing, setRefreshing] = useState(false)
  const workOrdersQuery = useWorkOrders({ ...scope, ...getStatusFilterQuery(filter) }, canView && hasFarm)
  // Hiện đủ danh sách, không có nút "Xem thêm" (user, 02/12/2026): còn trang thì tự tải tiếp
  useLoadAllPages(workOrdersQuery, canView && hasFarm)
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []

  if (!canView) return <Redirect href="/(tabs)/home" />

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refetchVisibleQueries(queryClient)
    } finally {
      setRefreshing(false)
    }
  }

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
        <Text variant="small" color={palette.textSecondary}>
          {t('Không có phiếu công việc nào')}
        </Text>
      )
    }
    return workOrders.map((workOrder, index) => (
      <WorkOrderRow
        key={workOrder._id}
        workOrder={workOrder}
        houseName={getHouseName(workOrder.house_id)}
        hasDivider={index < workOrders.length - 1}
        onPress={() => router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: workOrder._id } })}
      />
    ))
  }

  const renderBody = () => {
    if (farmQuery.isLoading) return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT * 2} radius={Radius.lg} />
    if (farmQuery.isError) {
      return <EmptyState message={t('Không tải được')} actionLabel={t('Thử lại')} onAction={() => farmQuery.refetch()} />
    }
    if (!hasFarm) return <EmptyState message={t('Bạn chưa được mời vào farm nào')} />
    return (
      <>
        <FarmHouseFilterBar {...filterBarProps} />
        {canPerform(user, 'viewOpsMetrics') && <OpsMetricsCard farmId={farm?._id ?? null} houseId={house?._id ?? null} />}
        <Card>
          <ChoiceChips
            placement="card"
            options={WORK_ORDER_STATUS_FILTERS.map(id => ({ id, label: t(WORK_ORDER_STATUS_FILTER_LABELS[id]) }))}
            selectedId={filter}
            onSelect={setFilter}
            accessibilityLabel={t('Lọc trạng thái')}
          />
          <View style={[styles.list, { borderTopColor: palette.divider }]}>{renderList()}</View>
        </Card>
        <Text variant="small" color={palette.textSecondary}>
          {t(
            'Phiếu công việc mở tự động từ cảnh báo thiết bị hoặc khi chuyên gia xác nhận cần tới nhà; chủ trại cũng mở được bằng tay. Làm xong, sự cố có dữ liệu để kiểm thì hệ thống kiểm dữ liệu phục hồi trước, rồi chủ trại duyệt.',
          )}
        </Text>
      </>
    )
  }

  return (
    <View key={language} style={[styles.screen, { backgroundColor: palette.background }]}>
      <AppHeader title={t('Phiếu công việc')} onBack={goBack} />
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
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, gap: Spacing.md },
  list: { borderTopWidth: BorderWidth.hairline, paddingTop: Spacing.xs },
})
