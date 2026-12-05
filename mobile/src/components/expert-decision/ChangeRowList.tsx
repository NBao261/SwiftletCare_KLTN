import { StyleSheet, View } from 'react-native'
import { MinusCircleIcon, PencilSimpleIcon, PlusCircleIcon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ChangeRow } from '@/utils/expertDecision.utils'

const ICON_SIZE = 16
// Biểu tượng nằm giữa dòng chữ đầu tiên của câu
const ICON_OFFSET = (Typography.small.lineHeight - ICON_SIZE) / 2

interface ChangeRowListProps {
  rows: ChangeRow[]
}

// Các dòng thay đổi trên thẻ thay đổi tham số và thẻ đề xuất hệ số, như web: khối nền Paper trong card, các dòng cách nhau bằng vạch
// mảnh. Một chỉ số: tên bên trái, giá trị cũ gạch ngang → giá trị mới đậm bên phải. Một câu thêm / bỏ / sửa (khung giờ đếm, vòng đếm)
// có biểu tượng ở đầu
export function ChangeRowList({ rows }: ChangeRowListProps) {
  const palette = usePalette()
  const sentenceIcon = {
    added: { Icon: PlusCircleIcon, color: palette.text },
    removed: { Icon: MinusCircleIcon, color: palette.severityCritical },
    changed: { Icon: PencilSimpleIcon, color: palette.textSecondary },
  }

  return (
    <View style={[styles.box, { backgroundColor: palette.surfaceStrong }]}>
      {rows.map((row, index) => {
        const dividerStyle = index > 0 && [styles.divider, { borderTopColor: palette.divider }]
        if (row.kind === 'value') {
          return (
            <View key={`${index}-${row.label}`} style={[styles.valueRow, dividerStyle]}>
              <Text variant="small" style={styles.label}>
                {row.label}
              </Text>
              <Text variant="small" style={styles.values}>
                <Text variant="small" color={palette.textSecondary} style={styles.oldValue}>
                  {row.before}
                </Text>
                <Text variant="small" color={palette.textSecondary}>
                  {' → '}
                </Text>
                <Text variant="small" weight="bold">
                  {row.after}
                </Text>
              </Text>
            </View>
          )
        }
        const { Icon, color } = sentenceIcon[row.kind]
        return (
          <View key={`${index}-${row.text}`} style={[styles.sentenceRow, dividerStyle]}>
            <Icon size={ICON_SIZE} color={color} weight="bold" style={styles.icon} />
            <Text variant="small" style={styles.sentence}>
              {row.text}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { borderRadius: Radius.md, paddingHorizontal: Spacing.md },
  divider: { borderTopWidth: BorderWidth.hairline },
  valueRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md, paddingVertical: Spacing.sm },
  label: { flex: 1, minWidth: 0 },
  // Giá trị dài (khung giờ đếm) xuống dòng, vẫn canh phải
  values: { flexShrink: 1, maxWidth: '60%', textAlign: 'right' },
  oldValue: { textDecorationLine: 'line-through' },
  sentenceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, paddingVertical: Spacing.sm },
  icon: { marginTop: ICON_OFFSET },
  sentence: { flex: 1, minWidth: 0 },
})
