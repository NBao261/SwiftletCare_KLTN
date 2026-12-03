import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { RetryLine } from '@/components/common/RetryLine'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import { t } from '@/utils/i18n.utils'

const ROW_SKELETON_HEIGHT = 56

interface TechnicianDeviceWorkOrdersProps {
  // _id của bộ điều khiển hoặc camera (node_id của phiếu)
  nodeId: string
  houseName: string
  // Đóng sheet trước khi mở chi tiết phiếu, để quay lại thấy màn nhà chứ không thấy sheet cũ
  onCloseSheet: () => void
}

/** Phiếu công việc đang mở của một thiết bị, ở cuối sheet chi tiết thiết bị trên màn nhà kỹ thuật viên (FARM-FR-015, OPS-FR-002):
 * thợ đứng trước thiết bị thấy ngay phiếu nào đang làm trên nó. Lọc ở backend theo nodeId, tải thêm theo meta */
export function TechnicianDeviceWorkOrders({ nodeId, houseName, onCloseSheet }: TechnicianDeviceWorkOrdersProps) {
  const palette = usePalette()
  const workOrdersQuery = useWorkOrders({ nodeId, open: 'true' })
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []
  const total = workOrdersQuery.data?.pages[0]?.meta?.total ?? workOrders.length

  const openWorkOrder = (workOrderId: string) => {
    onCloseSheet()
    router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
  }

  const renderBody = () => {
    if (workOrdersQuery.isLoading) {
      return <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} color={palette.surfaceStrong} />
    }
    if (workOrdersQuery.isError) {
      return <RetryLine message={t('Không tải được phiếu công việc')} onRetry={() => workOrdersQuery.refetch()} />
    }
    if (workOrders.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Thiết bị không có phiếu nào đang mở')}
        </Text>
      )
    }
    return (
      <>
        {workOrders.map((workOrder, index) => (
          <WorkOrderRow
            key={workOrder._id}
            workOrder={workOrder}
            houseName={houseName}
            hasDivider={index < workOrders.length - 1}
            onPress={() => openWorkOrder(workOrder._id)}
          />
        ))}
        {workOrdersQuery.hasNextPage && (
          <Button
            variant="link"
            size="sm"
            label={t('Tải thêm ({count})', { count: total - workOrders.length })}
            onPress={() => workOrdersQuery.fetchNextPage()}
            loading={workOrdersQuery.isFetchingNextPage}
          />
        )}
      </>
    )
  }

  return (
    <View style={styles.block}>
      <Text variant="body" weight="semiBold">
        {workOrdersQuery.isLoading || workOrdersQuery.isError
          ? t('Phiếu đang mở')
          : t('Phiếu đang mở ({count})', { count: total })}
      </Text>
      {renderBody()}
    </View>
  )
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm, marginTop: Spacing.lg },
})
