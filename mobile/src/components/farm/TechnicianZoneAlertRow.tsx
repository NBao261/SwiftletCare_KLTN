import { StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { CaretRightIcon, WarningIcon } from 'phosphor-react-native'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { AlertSeverity } from '@/types'
import { getSeverityLevel, getSeverityLevelColors } from '@/utils/severity.utils'
import { t } from '@/utils/i18n.utils'

// Nền loang chéo từ góc trên trái, như banner cảnh báo khẩn ở Trang chủ (UrgentAlertBanner)
const GRADIENT_START = { x: 0, y: 0 }
const GRADIENT_END = { x: 1, y: 1 }

interface TechnicianZoneAlertRowProps {
  count: number
  // Câu riêng thay cho "n cảnh báo đang hiệu lực" (màn nhà chuyên gia: "n cảnh báo chờ kiểm chứng")
  label?: string
  severity: AlertSeverity
  onPress: () => void
  // Nền cam loang (user, 03/12/2026, màn nhà chuyên gia) thay cho nền màu theo mức; cùng cặp màu với banner cảnh báo khẩn
  isGradient?: boolean
}

// Bản riêng của kỹ thuật viên, chép từ ZoneAlertRow (04/12/2026, review PR: mỗi role một màn riêng): sửa khối của chủ trại
// không đổi màn kỹ thuật viên, và ngược lại
// Một hàng cảnh báo, màu theo mức cao nhất: trên lưới cảm biến ở màn nhà của chủ trại, và là mục Cảnh báo ở màn nhà chuyên gia
export function TechnicianZoneAlertRow({
  count,
  label: customLabel,
  severity,
  onPress,
  isGradient = false,
}: TechnicianZoneAlertRowProps) {
  const palette = usePalette()
  const colors = getSeverityLevelColors(getSeverityLevel(severity), palette)
  const label = customLabel ?? t('{count} cảnh báo đang hiệu lực', { count })
  // Nền loang: icon trắng trên vùng cam, chữ Ink như banner khẩn; nền theo mức: chữ, icon màu chữ của mức
  const iconColor = isGradient ? palette.onInverse : colors.text
  const textColor = isGradient ? palette.text : colors.text

  return (
    <Card
      style={[styles.row, isGradient ? styles.gradientRow : { backgroundColor: colors.background }]}
      onPress={onPress}
      accessibilityLabel={label}
    >
      {isGradient && (
        <LinearGradient
          colors={[palette.alert, palette.urgentAlertGradientEnd]}
          start={GRADIENT_START}
          end={GRADIENT_END}
          style={StyleSheet.absoluteFill}
        />
      )}
      <WarningIcon size={20} color={iconColor} weight="bold" />
      <Text variant="body" weight="semiBold" color={textColor} style={styles.text}>
        {label}
      </Text>
      <CaretRightIcon size={16} color={textColor} />
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing.md },
  // Nền loang vẽ bằng lớp phủ bên trong: thẻ trong suốt, cắt theo góc bo
  gradientRow: { backgroundColor: 'transparent', overflow: 'hidden' },
  text: { flex: 1 },
})
