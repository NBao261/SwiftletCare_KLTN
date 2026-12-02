import { StyleSheet, View } from 'react-native'
import { CappedList } from '@/components/common/CappedList'
import { BottomSheet } from '@/components/ui/bottom-sheet'
import { EmptyState } from '@/components/ui/empty-state'
import { Text } from '@/components/ui/text'
import { BorderWidth, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { ChangeHistoryEntry } from '@/types'

interface ChangeHistorySheetProps {
  visible: boolean
  onClose: () => void
  title: string
  // Mới nhất trước
  entries: ChangeHistoryEntry[]
  emptyText: string
}

// Sheet lịch sử sửa dùng chung (vòng đếm, lịch đếm): mỗi lần sửa một dòng, mới nhất trước, hiện đủ mọi lần sửa; nhiều hơn 5 dòng thì
// khung cố định cuộn bên trong, không có nút "Xem thêm" (user, 02/12/2026)
export function ChangeHistorySheet({ visible, onClose, title, entries, emptyText }: ChangeHistorySheetProps) {
  const palette = usePalette()

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="heading">{title}</Text>
      {entries.length === 0 ? (
        <EmptyState message={emptyText} />
      ) : (
        <CappedList
          emptyText={emptyText}
          rows={entries.map((entry, index) => (
            <View
              key={entry.key}
              style={[
                styles.row,
                index < entries.length - 1 && { borderBottomWidth: BorderWidth.hairline, borderBottomColor: palette.divider },
              ]}
            >
              <View style={styles.texts}>
                <Text variant="body" weight="medium">
                  {entry.title}
                </Text>
                <Text variant="small" color={palette.textSecondary}>
                  {entry.caption}
                </Text>
              </View>
              {entry.trailing ? (
                <Text variant="small" color={palette.textSecondary}>
                  {entry.trailing}
                </Text>
              ) : null}
            </View>
          ))}
        />
      )}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.md, paddingVertical: Spacing.md },
  texts: { flex: 1, gap: Spacing.xs },
})
