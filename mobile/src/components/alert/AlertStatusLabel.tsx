import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertStatus } from '@/types'
import { getAlertStatusLabel } from '@/utils/label.utils'

const DOT_SIZE = 8

// Trạng thái cảnh báo: chấm màu + chữ, màu lấy từ nhóm trạng thái xử lý của theme như web: chờ xác nhận xanh dương, đã xác nhận
// lime, đã xử lý và bác bỏ xám
export function AlertStatusLabel({ status }: { status: AlertStatus }) {
  const palette = usePalette()
  const dotColor: Record<AlertStatus, string> = {
    ACTIVE: palette.statusNew,
    ACKNOWLEDGED: palette.statusInProgress,
    RESOLVED: palette.statusResolved,
    DISMISSED: palette.statusResolved,
  }

  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: dotColor[status] }]} />
      <Text variant="small" weight="semiBold" numberOfLines={1}>
        {getAlertStatusLabel(status)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
