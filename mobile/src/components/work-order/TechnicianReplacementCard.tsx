import { useState } from 'react'
import { StyleSheet } from 'react-native'
import { router } from 'expo-router'
import { StatRow } from '@/components/analytics/StatRow'
import { LabelReceiveSheet } from '@/components/common/LabelReceiveSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { useReceiveReplacement } from '@/hooks/work-order/useReceiveReplacement'
import type { WorkOrder } from '@/types'
import { getSettingsErrorMessage, readApiError } from '@/utils/apiError.utils'
import { formatDateTime } from '@/utils/date.utils'
import { t } from '@/utils/i18n.utils'
import { canReceiveReplacement } from '@/utils/workOrder.utils'

interface TechnicianReplacementCardProps {
  workOrder: WorkOrder
  onMessage: (message: string) => void
}

// Câu lỗi khi nhận máy thay, theo mã của backend (api-spec: 409 WRONG_REPLACEMENT_DEVICE, 409 sai trạng thái, 403 nhà khác)
function getReceiveErrorMessage(error: unknown): string {
  if (readApiError(error).code === 'WRONG_REPLACEMENT_DEVICE') {
    return t('Nhãn này không phải thiết bị Quản trị viên đã cấp cho phiếu.')
  }
  return getSettingsErrorMessage(error, {
    403: t('Chỉ kỹ thuật viên được giao nhà này hoặc chủ trại mới làm được'),
    409: t('Phiếu vừa đổi trạng thái hoặc thiết bị cấp đã bị thu hồi. Tải lại để xem.'),
  })
}

// Thiết bị thay từ kho của phiếu (OPS-FR-011), khối riêng của màn kỹ thuật viên: các mốc đã yêu cầu · Quản trị viên đã cấp · đã nhận,
// mã thiết bị được cấp; đã cấp thì quét nhãn nhận máy (phiếu về Đang làm), nhận rồi thì thay thiết bị ở Cài đặt nhà rồi báo xong
export function TechnicianReplacementCard({ workOrder, onMessage }: TechnicianReplacementCardProps) {
  const palette = usePalette()
  const receive = useReceiveReplacement(workOrder._id)
  const [isSheetOpen, setSheetOpen] = useState(false)
  // Mỗi lần mở sheet một key mới để bắt đầu lại từ khung quét
  const [sheetKey, setSheetKey] = useState(0)
  const { replacement } = workOrder
  if (!replacement) return null

  const deviceLine = !replacement.allocated_at
    ? t('Chờ Quản trị viên cấp thiết bị')
    : replacement.device_id
      ? t('Thiết bị được cấp: {device}', { device: replacement.device_id })
      : t('Quản trị viên đã cấp thiết bị thay')
  const canReceive = canReceiveReplacement(workOrder)
  const needsSwap = Boolean(replacement.received_at) && workOrder.status === 'IN_PROGRESS'

  const openSheet = () => {
    receive.reset()
    setSheetKey(key => key + 1)
    setSheetOpen(true)
  }
  // Cài đặt nhà của kỹ thuật viên (route chọn màn theo role), mở sẵn Zone của phiếu
  const openHouseSettings = () =>
    router.push({
      pathname: '/(tabs)/farms/[houseId]/settings',
      params: { houseId: workOrder.house_id, zoneId: workOrder.zone_id ?? '' },
    })

  return (
    <Card style={styles.card}>
      <Text variant="body" weight="semiBold">
        {t('Thiết bị thay từ kho')}
      </Text>
      <StatRow label={t('Đã yêu cầu')} value={formatDateTime(replacement.requested_at)} />
      <StatRow
        label={t('Quản trị viên đã cấp')}
        value={replacement.allocated_at ? formatDateTime(replacement.allocated_at) : '_'}
      />
      <StatRow label={t('Đã nhận')} value={replacement.received_at ? formatDateTime(replacement.received_at) : '_'} />
      <Text variant="small" color={palette.textSecondary}>
        {deviceLine}
      </Text>
      {canReceive && <Button label={t('Quét nhãn nhận máy')} size="sm" onPress={openSheet} />}
      {needsSwap && (
        <>
          <Text variant="small" color={palette.textSecondary}>
            {t('Thay thiết bị ở Cài đặt nhà (mục thiết bị, nút Thay), rồi báo xong.')}
          </Text>
          <Button label={t('Mở Cài đặt nhà')} variant="outline" size="sm" onPress={openHouseSettings} />
        </>
      )}
      <LabelReceiveSheet
        key={`replacement-${sheetKey}`}
        visible={isSheetOpen}
        title={t('Nhận thiết bị thay')}
        hint={t('Nhận xong, phiếu về Đang làm; thay thiết bị ở Cài đặt nhà rồi báo xong.')}
        submitLabel={t('Nhận thiết bị')}
        isSubmitting={receive.isPending}
        error={receive.error ? getReceiveErrorMessage(receive.error) : null}
        onSubmit={deviceId =>
          receive.mutate(deviceId, {
            onSuccess: () => {
              setSheetOpen(false)
              onMessage(t('Đã nhận thiết bị {device}', { device: deviceId }))
            },
          })
        }
        onClose={() => setSheetOpen(false)}
      />
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { gap: Spacing.sm },
})
