import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertSeverity } from '@/types'
import { getSeverityLabel } from '@/utils/label.utils'
import { getSeverityLevel, getSeverityLevelColors, type SeverityLevel } from '@/utils/severity.utils'

export const SEVERITY_DOT_SIZE = 8

// Màu theo cấp, đúng web (frontend/src/constants/severity.ts): Khẩn cấp đỏ chữ trắng, Cao cam đặc chữ trắng, Trung bình cam
// nhạt chữ cam đậm, Thấp xám ấm. Chấm lấy màu chữ của cấp; luôn kèm chữ, không chỉ màu
export function getSeverityStyle(level: SeverityLevel, palette: ReturnType<typeof usePalette>) {
  const colors = getSeverityLevelColors(level, palette)
  return { background: colors.background, text: colors.text, dot: colors.text }
}

interface SeverityLabelProps {
  severity: AlertSeverity
  // Cảnh báo đã kết luận / đã đóng (chuyên gia, user 01/12/2026): viên xám đặc chữ trắng (màu "Đã xử lý"), khác hẳn viên xám nhạt
  // của mức Thấp, để nhìn là biết cảnh báo không còn hiệu lực
  isMuted?: boolean
}

// Nhãn mức nghiêm trọng: chấm màu + chữ viết hoa trong viên bo tròn
export function SeverityLabel({ severity, isMuted = false }: SeverityLabelProps) {
  const palette = usePalette()
  const style = isMuted
    ? { background: palette.statusResolved, text: palette.onInverse, dot: palette.onInverse }
    : getSeverityStyle(getSeverityLevel(severity), palette)

  return (
    <View style={[styles.pill, { backgroundColor: style.background }]}>
      <View style={[styles.dot, { backgroundColor: style.dot }]} />
      <Text variant="small" weight="semiBold" color={style.text} style={styles.label}>
        {getSeverityLabel(severity)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  dot: { width: SEVERITY_DOT_SIZE, height: SEVERITY_DOT_SIZE, borderRadius: Radius.full },
  label: { textTransform: 'uppercase' },
})
