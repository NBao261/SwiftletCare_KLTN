import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { RetryLine } from '@/components/common/RetryLine'
import { RemoveDeviceSheet, type RemoveDeviceTarget } from '@/components/farm/settings/RemoveDeviceSheet'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDateTime } from '@/utils/date.utils'
import { getRestoreHoursLeft } from '@/utils/device.utils'
import type { RemovedDeviceListItem } from '@/utils/deviceWork.utils'
import { t } from '@/utils/i18n.utils'

interface RemovedDevicesListProps {
  // Thiết bị gỡ trong 24 giờ còn khôi phục được (FARM-FR-008, GET …?removed=recent), kèm nơi nó từng lắp
  items: RemovedDeviceListItem[]
  isError: boolean
  onRetry: () => void
  // Khôi phục xong: màn báo câu kết quả
  onRestored: (message: string) => void
}

// Khối "Đã gỡ trong 24 giờ" của màn Thiết bị, như web (RemovedDevicesSection): gỡ lúc, lý do, số giờ còn lại và nút khôi phục kèm lý
// do (RemoveDeviceSheet chế độ restore). Không có thiết bị nào và tải được thì không hiện gì
export function RemovedDevicesList({ items, isError, onRetry, onRestored }: RemovedDevicesListProps) {
  const palette = usePalette()
  const [target, setTarget] = useState<RemoveDeviceTarget | null>(null)
  // Mỗi lần mở sheet một key mới để ô lý do bắt đầu trống
  const [sheetKey, setSheetKey] = useState(0)

  if (items.length === 0 && !isError) return null

  const openRestore = (item: RemovedDeviceListItem) => {
    setSheetKey(key => key + 1)
    setTarget({ mode: 'restore', kind: item.kind, recordId: item._id, deviceId: item.device_id })
  }

  return (
    <>
      <Card>
        <View style={styles.head}>
          <Text variant="body" weight="semiBold">
            {t('Đã gỡ trong 24 giờ')}
          </Text>
          <Text variant="small" color={palette.textSecondary}>
            {t('Gỡ nhầm thì khôi phục được trong 24 giờ; sau đó phải đăng ký lại như thiết bị mới.')}
          </Text>
        </View>
        {isError && <RetryLine message={t('Không tải được danh sách thiết bị đã gỡ')} onRetry={onRetry} />}
        {items.map((item, index) => (
          <View
            key={item._id}
            style={[styles.row, index > 0 && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider }]}
          >
            <View style={styles.texts}>
              <Text variant="body" weight="semiBold" numberOfLines={1}>
                {item.device_id}
              </Text>
              <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
                {`${item.kind === 'controller' ? t('Bộ điều khiển') : t('Camera AI')} · ${item.place}`}
              </Text>
              <Text variant="small" color={palette.textSecondary}>
                {t('Gỡ lúc {time} · {reason}', {
                  time: item.decommissioned_at ? formatDateTime(item.decommissioned_at) : '_',
                  reason: item.decommission_reason || '_',
                })}
              </Text>
              <Text variant="small" color={palette.textSecondary}>
                {t('Còn {hours} giờ để khôi phục', { hours: getRestoreHoursLeft(item.restorable_until) })}
              </Text>
            </View>
            <Button
              label={t('Khôi phục')}
              variant="link"
              onPress={() => openRestore(item)}
              accessibilityLabel={t('Khôi phục {device}', { device: item.device_id })}
            />
          </View>
        ))}
      </Card>
      <RemoveDeviceSheet
        key={`restore-${sheetKey}`}
        target={target}
        onClose={() => setTarget(null)}
        onDone={message => {
          setTarget(null)
          onRestored(message)
        }}
      />
    </>
  )
}

const styles = StyleSheet.create({
  head: { gap: Spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: Spacing.xs },
})
