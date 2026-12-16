import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { AlertRow } from '@/components/alert/AlertRow'
import { RetryLine } from '@/components/common/RetryLine'
import { WorkOrderRow } from '@/components/work-order/WorkOrderRow'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { useDeviceOpenAlerts } from '@/hooks/alert/useDeviceOpenAlerts'
import { usePalette } from '@/hooks/theme/usePalette'
import { useNow } from '@/hooks/time/useNow'
import { useWorkOrders } from '@/hooks/work-order/useWorkOrders'
import type { Alert } from '@/types'
import { t } from '@/utils/i18n.utils'

const ROW_SKELETON_HEIGHT = 56
// Giờ "… phút trước" của hàng cảnh báo cập nhật mỗi phút
const NOW_REFRESH_MS = 60 * 1000

interface DeviceOpenWorkProps {
  // _id của bộ điều khiển hoặc camera (node_id của cảnh báo và phiếu)
  nodeId: string
  houseName: string
  // Đóng sheet trước khi mở chi tiết, để quay lại thấy màn cài đặt chứ không thấy sheet cũ
  onCloseSheet: () => void
}

// Việc còn mở của một thiết bị ở sheet thiết bị của chủ trại (FARM-FR-015, 10/12/2026), như mục việc ở sheet thiết bị của web: cảnh
// báo thiết bị còn hiệu lực và phiếu công việc đang mở; bấm một dòng mở trang của nó. Cảnh báo, phiếu lọc ở backend theo nodeId
export function DeviceOpenWork({ nodeId, houseName, onCloseSheet }: DeviceOpenWorkProps) {
  const palette = usePalette()
  const now = useNow(NOW_REFRESH_MS)
  const alertsQuery = useDeviceOpenAlerts(nodeId, true)
  const workOrdersQuery = useWorkOrders({ nodeId, open: 'true' })
  const alerts = alertsQuery.data?.data ?? []
  const alertTotal = alertsQuery.data?.meta?.total ?? alerts.length
  const workOrders = workOrdersQuery.data?.pages.flatMap(page => page.data) ?? []
  const workOrderTotal = workOrdersQuery.data?.pages[0]?.meta?.total ?? workOrders.length

  const openAlert = (alert: Alert) => {
    onCloseSheet()
    router.push({ pathname: '/alert/[alertId]', params: { alertId: alert._id } })
  }

  const openWorkOrder = (workOrderId: string) => {
    onCloseSheet()
    router.push({ pathname: '/work-orders/[workOrderId]', params: { workOrderId } })
  }

  const renderLoading = () => (
    <Skeleton width="100%" height={ROW_SKELETON_HEIGHT} radius={Radius.md} color={palette.surfaceStrong} />
  )

  const renderAlerts = () => {
    if (alertsQuery.isLoading) return renderLoading()
    if (alertsQuery.isError) return <RetryLine message={t('Không tải được cảnh báo')} onRetry={() => alertsQuery.refetch()} />
    if (alerts.length === 0) {
      return (
        <Text variant="small" color={palette.textSecondary}>
          {t('Thiết bị không có cảnh báo nào đang mở')}
        </Text>
      )
    }
    return alerts.map(alert => <AlertRow key={alert._id} alert={alert} locationText={houseName} now={now} onPress={openAlert} />)
  }

  const renderWorkOrders = () => {
    if (workOrdersQuery.isLoading) return renderLoading()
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
            label={t('Tải thêm ({count})', { count: workOrderTotal - workOrders.length })}
            onPress={() => workOrdersQuery.fetchNextPage()}
            loading={workOrdersQuery.isFetchingNextPage}
          />
        )}
      </>
    )
  }

  return (
    <View style={[styles.block, { borderTopColor: palette.divider }]}>
      <Text variant="body" weight="semiBold">
        {alertsQuery.isLoading || alertsQuery.isError
          ? t('Cảnh báo đang mở')
          : t('Cảnh báo đang mở ({count})', { count: alertTotal })}
      </Text>
      {renderAlerts()}
      <Text variant="body" weight="semiBold">
        {workOrdersQuery.isLoading || workOrdersQuery.isError
          ? t('Phiếu đang mở')
          : t('Phiếu đang mở ({count})', { count: workOrderTotal })}
      </Text>
      {renderWorkOrders()}
    </View>
  )
}

const styles = StyleSheet.create({
  // Đường kẻ ngăn phần thông tin thiết bị phía trên, dày gấp đôi đường kẻ giữa các dòng
  block: { gap: Spacing.sm, paddingTop: Spacing.lg, borderTopWidth: BorderWidth.hairline * 2 },
})
