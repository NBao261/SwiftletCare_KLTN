import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { ChoiceChips } from '@/components/analytics/ChoiceChips'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ChoiceChip } from '@/components/ui/choice-chip'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { useZoneDirectory } from '@/hooks/farm/useZoneDirectory'
import { usePalette } from '@/hooks/theme/usePalette'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import type { WorkOrderListParams } from '@/services/api/workOrder.api'
import { t } from '@/utils/i18n.utils'

// Lọc theo bước làm của thợ: chưa đóng (mặc định), chưa bắt đầu, đang làm, chờ thiết bị thay (OPS-FR-011), chờ chủ trại duyệt, đã
// đóng, tất cả (gồm đang kiểm dữ liệu, đã huỷ) — như các tab trạng thái của web
type TechnicianWorkOrderFilter = 'open' | 'notStarted' | 'inProgress' | 'waitingParts' | 'awaiting' | 'closed' | 'all'
const SKELETON_ROWS = 4
const ROW_SKELETON_HEIGHT = 72

// Tham số GET /work-orders của từng bộ lọc
const FILTER_PARAMS: Record<TechnicianWorkOrderFilter, Omit<WorkOrderListParams, 'page' | 'limit'>> = {
  open: { open: 'true' },
  notStarted: { status: 'OPEN' },
  inProgress: { status: 'IN_PROGRESS' },
  waitingParts: { status: 'WAITING_PARTS' },
  awaiting: { status: 'AWAITING_APPROVAL' },
  closed: { open: 'false' },
  all: {},
}

// Câu khi danh sách trống, theo bộ lọc
const EMPTY_MESSAGES: Record<TechnicianWorkOrderFilter, string> = {
  open: 'Không có phiếu công việc nào đang mở',
  notStarted: 'Không có phiếu nào chưa bắt đầu',
  inProgress: 'Không có phiếu nào đang làm',
  waitingParts: 'Không có phiếu nào chờ thiết bị thay',
  awaiting: 'Không có phiếu nào chờ chủ trại duyệt',
  closed: 'Chưa có phiếu công việc đã đóng',
  all: 'Chưa có phiếu công việc nào',
}

// Danh sách phiếu công việc của kỹ thuật viên: backend chỉ trả phiếu của nhà được giao; chip "Giao cho tôi" bật sẵn, tắt thì thấy
// cả phiếu của người khác ở cùng nhà (người trực phụ, ca khác)
interface TechnicianWorkOrderListProps {
  // Khoảng đệm cuối danh sách: chừa thanh tab nổi (trong tab) hoặc vùng an toàn (stack gốc)
  bottomPadding: number
  // Nhà đang lọc ở hàng lọc của tab Công việc: chỉ phiếu của nhà đó, mặc định cả phiếu của người khác
  houseId?: string
}

export function TechnicianWorkOrderList({ bottomPadding, houseId }: TechnicianWorkOrderListProps) {
  const palette = usePalette()
  const [filter, setFilter] = useState<TechnicianWorkOrderFilter>('open')
  const [isOnlyMine, setOnlyMine] = useState(!houseId)
  const [isRefreshing, setRefreshing] = useState(false)
  const { houseById } = useZoneDirectory()
  const workOrdersQuery = useWorkOrders({ ...FILTER_PARAMS[filter], houseId, assigneeId: isOnlyMine ? 'me' : undefined })
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await workOrdersQuery.refetch()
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
      // Đang lọc phiếu của mình mà trống: gợi ý xem cả phiếu của nhà được giao
      return (
        <EmptyState
          message={t(EMPTY_MESSAGES[filter])}
          actionLabel={isOnlyMine ? t('Xem cả phiếu của người khác') : undefined}
          onAction={isOnlyMine ? () => setOnlyMine(false) : undefined}
        />
      )
    }
    return workOrders.map((workOrder, index) => (
      <WorkOrderRow
        key={workOrder._id}
        workOrder={workOrder}
        houseName={houseById.get(workOrder.house_id)?.name ?? '_'}
        hasDivider={index < workOrders.length - 1}
        onPress={() => router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId: workOrder._id } })}
      />
    ))
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor={palette.textSecondary}
          colors={[palette.text]}
        />
      }
    >
      <View style={styles.filters}>
        <ChoiceChip
          label={t('Giao cho tôi')}
          isSelected={isOnlyMine}
          onPress={() => setOnlyMine(current => !current)}
          accessibilityLabel={
            isOnlyMine ? t('Đang xem phiếu giao cho tôi, bấm để xem cả phiếu của người khác') : t('Chỉ xem phiếu giao cho tôi')
          }
        />
        <View style={[styles.separator, { backgroundColor: palette.divider }]} />
        <View style={styles.statusChips}>
          <ChoiceChips
            options={[
              { id: 'open', label: t('Chưa đóng') },
              { id: 'notStarted', label: t('Chưa bắt đầu') },
              { id: 'inProgress', label: t('Đang làm') },
              { id: 'waitingParts', label: t('Chờ thiết bị thay') },
              { id: 'awaiting', label: t('Chờ duyệt') },
              { id: 'closed', label: t('Đã đóng') },
              { id: 'all', label: t('Tất cả') },
            ]}
            selectedId={filter}
            onSelect={setFilter}
            accessibilityLabel={t('Lọc phiếu công việc theo trạng thái')}
          />
        </View>
      </View>
      <Card>{renderList()}</Card>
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
        {t('Tới nhà thì bấm Bắt đầu làm; làm xong báo kèm ảnh. Phiếu đóng khi dữ liệu đã phục hồi và chủ trại duyệt.')}
      </Text>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs, gap: Spacing.md },
  filters: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  separator: { width: 1, height: Spacing.lg },
  statusChips: { flex: 1 },
  more: { alignSelf: 'center' },
})
