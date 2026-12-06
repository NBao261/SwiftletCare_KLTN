import { StyleSheet, View } from 'react-native'
import { CaretDownIcon } from 'phosphor-react-native'
import { Button } from '@/components/ui/button'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

interface ActivityFilterRowProps {
  // Câu số mục bên trái; chuỗi rỗng khi chưa có số
  countText: string
  // Giá trị đang lọc ghi trên nút
  filterLabel: string
  onOpenFilter: () => void
}

// Hàng lọc gọn của màn Hoạt động chuyên gia: số mục đang hiện bên trái, nút "… ▾" mở bảng chọn bên phải (user, 05/12/2026)
export function ActivityFilterRow({ countText, filterLabel, onOpenFilter }: ActivityFilterRowProps) {
  const palette = usePalette()
  return (
    <View style={styles.row}>
      <Text variant="small" color={palette.textSecondary} style={styles.flex}>
        {countText}
      </Text>
      <Button label={filterLabel} variant="outline" size="sm" trailingIcon={CaretDownIcon} onPress={onOpenFilter} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  flex: { flex: 1 },
})
