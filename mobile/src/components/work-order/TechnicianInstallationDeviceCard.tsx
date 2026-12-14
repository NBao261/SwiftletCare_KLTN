import { StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { useInstallationPlans } from '@/hooks/installation/useInstallationPlans'
import { usePalette } from '@/hooks/theme/usePalette'
import type { WorkOrder } from '@/types'
import { formatDateTime } from '@/utils/date.utils'
import { getInstallationDeviceId } from '@/utils/installationPlan.utils'
import { buildWorkOrderReturnTo } from '@/utils/navigation.utils'
import { t } from '@/utils/i18n.utils'
import { translateNotificationText } from '@/utils/notificationText.utils'
import { needsDeviceRegistration } from '@/utils/workOrder.utils'

interface TechnicianInstallationDeviceCardProps {
  workOrder: WorkOrder
}

// Thiết bị của phiếu lắp đặt (FARM-FR-019, MF-09), khối riêng của màn kỹ thuật viên: đã hay chưa thiết lập thiết bị; chưa thì
// "Thiết lập thiết bị" mở Cài đặt nhà của kỹ thuật viên với sheet thêm thiết bị mở sẵn (Zone của phiếu là bộ điều khiển, không có
// Zone là camera); lúc kiểm vận hành thì các điều hệ thống còn thấy thiếu (commission_check)
export function TechnicianInstallationDeviceCard({ workOrder }: TechnicianInstallationDeviceCardProps) {
  const palette = usePalette()
  const canSetUp = needsDeviceRegistration(workOrder) && (workOrder.status === 'OPEN' || workOrder.status === 'IN_PROGRESS')
  const missing = workOrder.commission_check?.missing ?? []
  // Mã trên nhãn của máy phải lắp nằm ở dòng kế hoạch: điền sẵn vào bảng thêm thiết bị
  const plansQuery = useInstallationPlans(workOrder.house_id)
  const installationDeviceId = getInstallationDeviceId(plansQuery.data ?? [], workOrder)
  // Cài đặt nhà nằm trong tab, phiếu ở stack gốc: returnTo để ‹ gỡ bộ tab vừa mở và về đúng phiếu này, không về Trang chủ
  const openSetup = () =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: {
        houseId: workOrder.house_id,
        zoneId: workOrder.zone_id ?? '',
        setup: workOrder.zone_id ? 'controller' : 'camera',
        deviceId: installationDeviceId,
        returnTo: buildWorkOrderReturnTo(workOrder._id),
      },
    })

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Thiết bị')}
      </Text>
      <Text variant="small" color={palette.textSecondary}>
        {workOrder.node_id
          ? t('Đã thiết lập thiết bị cho phiếu này.')
          : t('Chưa thiết lập thiết bị. Thiết lập thiết bị trước khi báo xong.')}
      </Text>
      {canSetUp && <Button variant="outline" size="sm" label={t('Thiết lập thiết bị')} onPress={openSetup} />}
      {workOrder.status === 'VERIFYING' && (
        <View style={[styles.commission, { borderTopColor: palette.divider }]}>
          <Text variant="small" weight="semiBold">
            {t('Kiểm tra vận hành')}
          </Text>
          {workOrder.commission_check && missing.length > 0 && (
            <>
              <Text variant="small" color={palette.textSecondary}>
                {t('Kiểm lần gần nhất lúc {time}. Còn thiếu:', { time: formatDateTime(workOrder.commission_check.checked_at) })}
              </Text>
              {missing.map(text => (
                <Text key={text} variant="small">
                  {`• ${translateNotificationText(text)}`}
                </Text>
              ))}
            </>
          )}
          <Text variant="small" color={palette.textSecondary}>
            {t('Hệ thống kiểm mỗi phút. Hết thiếu thì phiếu chuyển sang Chờ duyệt.')}
          </Text>
        </View>
      )}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
  commission: { gap: Spacing.xs, paddingTop: Spacing.sm, borderTopWidth: BorderWidth.hairline },
})
