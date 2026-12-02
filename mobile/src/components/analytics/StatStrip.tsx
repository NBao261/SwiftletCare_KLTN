import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

export interface StatItem {
  label: string
  // Số đã định dạng; chưa có số thì "_"
  value: string
  unit?: string
  // Dòng nhỏ dưới số: ngưỡng, số lần đo, lúc đo…
  sub?: string
  // Số ngoài ngưỡng: số và dòng nhỏ tô cam (câu vẫn ghi rõ, không chỉ dựa vào màu)
  isWarning?: boolean
}

interface StatStripProps {
  items: StatItem[]
}

// Dải số tóm tắt như StatStrip của web, xếp lưới 2 cột cho điện thoại: khối nền Paper trong card trắng, ô cách nhau bằng
// đường kẻ mảnh; số lớn đậm, đơn vị nhỏ xám bên cạnh
export function StatStrip({ items }: StatStripProps) {
  const palette = usePalette()

  return (
    <View style={[styles.strip, { backgroundColor: palette.surfaceStrong }]}>
      {items.map((item, index) => {
        const isRightColumn = index % 2 === 1
        const isLowerRow = index >= 2
        const valueColor = item.value === '_' ? palette.textSecondary : item.isWarning ? palette.alert : palette.text
        return (
          <View
            key={item.label}
            style={[
              styles.cell,
              isRightColumn && { borderLeftWidth: BorderWidth.hairline, borderLeftColor: palette.divider },
              isLowerRow && { borderTopWidth: BorderWidth.hairline, borderTopColor: palette.divider },
            ]}
            accessible
            accessibilityLabel={[item.label, `${item.value}${item.unit ? ` ${item.unit}` : ''}`, item.sub]
              .filter(Boolean)
              .join(', ')}
          >
            <Text variant="small" color={palette.textSecondary} numberOfLines={2}>
              {item.label}
            </Text>
            <View style={styles.valueRow}>
              <Text variant="heading" weight="bold" color={valueColor} numberOfLines={1}>
                {item.value}
              </Text>
              {item.unit && (
                <Text variant="small" color={palette.textSecondary}>
                  {item.unit}
                </Text>
              )}
            </View>
            {item.sub && (
              <Text variant="small" color={item.isWarning ? palette.alert : palette.textSecondary} numberOfLines={2}>
                {item.sub}
              </Text>
            )}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: Radius.md, overflow: 'hidden' },
  cell: { width: '50%', padding: Spacing.md, gap: Spacing.xs },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.xs },
})
