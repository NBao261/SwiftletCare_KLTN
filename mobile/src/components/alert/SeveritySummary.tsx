import { Pressable, StyleSheet, View } from 'react-native'
import { getSeverityStyle } from '@/components/alert/SeverityLabel'
import { Skeleton } from '@/components/ui/skeleton'
import { Text } from '@/components/ui/text'
import { Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { t } from '@/utils/i18n.utils'
import { getSeverityLevelLabel, SEVERITY_LEVELS, type SeverityLevel } from '@/utils/severity.utils'

// Viên gọn một dòng (user, 05/12/2026: ô cao 64 chiếm nhiều chỗ): tên mức, số — không chấm màu (user, 06/12/2026)
const TILE_HEIGHT = 40
// Số lớn hơn thế ghi gọn "999+" để viên không phình ra
const MAX_SHOWN_COUNT = 999
// Độ mờ của ô không được chọn khi đang lọc một cấp — cùng mức với nút bị khoá (button.tsx)
const DIMMED_OPACITY = 0.5

interface SeveritySummaryProps {
  // null: không tải được số, ô hiện "_"
  counts: Record<SeverityLevel, number> | null
  selected: SeverityLevel | null
  onToggle: (level: SeverityLevel) => void
  isLoading: boolean
}

// Dải tóm tắt theo 4 cấp như web (Khẩn cấp · Cao · Trung bình · Thấp), 4 viên gọn một hàng, rộng theo chữ và số rồi chia đều phần còn lại, cũng là bộ lọc nhanh (đặc tả §2.2): chạm một ô để
// chỉ xem cấp đó, chạm lại để bỏ lọc. Màu mỗi ô là màu badge của cấp, giữ nguyên cả khi số 0; đang lọc một cấp thì các ô
// khác mờ đi (không viền) để ô đang chọn nổi lên
export function SeveritySummary({ counts, selected, onToggle, isLoading }: SeveritySummaryProps) {
  const palette = usePalette()
  if (isLoading) return <Skeleton width="100%" height={TILE_HEIGHT} radius={Radius.full} />

  return (
    <View style={styles.row}>
      {SEVERITY_LEVELS.map(level => {
        const style = getSeverityStyle(level, palette)
        const isSelected = selected === level
        const isDimmed = selected !== null && !isSelected
        const rawCount = counts?.[level]
        const count = rawCount === undefined ? '_' : rawCount > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : rawCount
        const label = getSeverityLevelLabel(level)
        return (
          <Pressable
            key={level}
            onPress={() => onToggle(level)}
            style={[styles.tile, { backgroundColor: style.background }, isDimmed && styles.dimmed]}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={t('{severity}: {count} cảnh báo', { severity: label, count })}
          >
            {/* Không tự thu nhỏ chữ: Android bỏ qua cỡ tối thiểu nên "Trung bình" từng teo lại khi số có 3 chữ số (user, 06/12/2026).
                Viên rộng theo nội dung; máy quá hẹp thì tên cắt "…" chứ chữ giữ nguyên cỡ */}
            <Text variant="small" weight="semiBold" color={style.text} numberOfLines={1} style={styles.label}>
              {label}
            </Text>
            <Text variant="body" weight="bold" color={style.text}>
              {count}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.sm },
  // Rộng theo tên và số (flexBasis auto), rồi chia đều phần thừa; thiếu chỗ thì co lại
  tile: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    height: TILE_HEIGHT,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  label: { flexShrink: 1 },
  dimmed: { opacity: DIMMED_OPACITY },
})
