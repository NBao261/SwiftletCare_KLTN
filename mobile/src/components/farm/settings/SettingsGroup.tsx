import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { CaretDownIcon, CaretRightIcon } from 'phosphor-react-native'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

interface SettingsGroupProps {
  title: string
  // Mở sẵn khi vào màn (nhóm hay chỉnh, hoặc nhóm chứa mục được mở thẳng tới)
  isInitiallyExpanded: boolean
  children: ReactNode
}

// Nhóm các mục cài đặt (accordion) ở Cài đặt nhà của chuyên gia (user, 01/12/2026): hàng tiêu đề nhỏ viết hoa kèm ▸ / ▾, không phải
// card nên các mục bên trong (mỗi mục một card SettingsSection) không bị lồng card trong card
export function SettingsGroup({ title, isInitiallyExpanded, children }: SettingsGroupProps) {
  const palette = usePalette()
  const [isExpanded, setExpanded] = useState(isInitiallyExpanded)
  const CaretIcon = isExpanded ? CaretDownIcon : CaretRightIcon

  return (
    <View style={styles.group}>
      <Pressable
        style={styles.header}
        onPress={() => setExpanded(current => !current)}
        hitSlop={Spacing.xs}
        accessibilityRole="button"
        accessibilityState={{ expanded: isExpanded }}
        accessibilityLabel={title}
      >
        <CaretIcon size={14} color={palette.textSecondary} weight="bold" />
        <Text variant="small" weight="semiBold" color={palette.textSecondary} style={styles.title}>
          {title}
        </Text>
      </Pressable>
      {isExpanded && <View style={styles.body}>{children}</View>}
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: Spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, minHeight: 44 },
  // Nhãn nhóm viết hoa như nhãn nhóm của Cài đặt nhà
  title: { flex: 1, textTransform: 'uppercase', letterSpacing: 1 },
  body: { gap: Spacing.md },
})
