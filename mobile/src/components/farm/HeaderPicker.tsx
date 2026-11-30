import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Chữ tiêu đề nhỏ nhất bằng ngần này cỡ heading khi tên dài (20 → 13)
const MIN_TITLE_SCALE = 0.65

interface HeaderPickerProps {
  title: string
  // Dòng nhỏ phía trên tiêu đề, ví dụ tên farm phía trên tên nhà: hai tên mỗi tên một dòng thay vì ghép rồi bị cắt
  caption?: string
  // Không truyền thì chỉ là tiêu đề, không có ▾ (chỉ có một farm/nhà để chọn)
  onPress?: () => void
  accessibilityLabel: string
}

// Tiêu đề trên thanh trên kèm ▾: chạm để mở sheet chọn farm hoặc chọn nhà
export function HeaderPicker({ title, caption, onPress, accessibilityLabel }: HeaderPickerProps) {
  const palette = usePalette()

  const titleRow = (
    <>
      {/* Tên dài (tên nhà, farm trong giới hạn độ dài) thu nhỏ chữ cho vừa một dòng thay vì bị cắt "…" */}
      <Text variant="heading" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={MIN_TITLE_SCALE} style={styles.title}>
        {title}
      </Text>
      {onPress && <CaretDownIcon size={16} color={palette.text} weight="bold" />}
    </>
  )

  return (
    <Pressable
      style={caption ? styles.stacked : styles.picker}
      onPress={onPress}
      disabled={!onPress}
      hitSlop={Spacing.xs}
      accessibilityRole={onPress ? 'button' : 'header'}
      accessibilityLabel={accessibilityLabel}
    >
      {caption ? (
        <>
          <Text variant="small" color={palette.textSecondary} numberOfLines={1}>
            {caption}
          </Text>
          <View style={styles.picker}>{titleRow}</View>
        </>
      ) : (
        titleRow
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  picker: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minWidth: 0 },
  stacked: { minWidth: 0 },
  title: { flexShrink: 1 },
})
