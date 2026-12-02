import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

interface SectionHeaderProps {
  title: string
  subtitle?: string
  // Nút ở góc phải tiêu đề, ví dụ nút khoảng thời gian
  action?: ReactNode
}

// Đầu một thẻ phân tích như FarmFrame của web: tiêu đề, một dòng giải thích, nút ở góc phải
export function SectionHeader({ title, subtitle, action }: SectionHeaderProps) {
  const palette = usePalette()
  return (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text variant="heading" style={styles.title}>
          {title}
        </Text>
        {action}
      </View>
      {subtitle && (
        <Text variant="small" color={palette.textSecondary}>
          {subtitle}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { gap: Spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  title: { flex: 1 },
})
