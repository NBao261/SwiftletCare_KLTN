import { useState, type ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Card } from '@/components/ui/card'
import { Text } from '@/components/ui/text'
import { Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

// Số dòng hiện tối đa trước khi khung cuộn bên trong
export const CAPPED_LIST_VISIBLE_ROWS = 5

interface CappedListProps {
  // Mỗi phần tử một dòng, đã có key
  rows: ReactNode[]
  // Câu hiện khi không có dòng nào, thay cho khung trống
  emptyText: string
  // Khoảng cách giữa các dòng (dòng là card riêng); dòng nằm chung một card thì để 0
  gap?: number
  // Danh sách nằm trong một card (card truyền overflow hidden): lề dọc của card, để khi cuộn dòng chạy sát mép card thay vì bị cắt
  // cách mép một dải trắng; câu báo trống nằm luôn trong card đó. Không truyền thì câu báo trống có card trắng riêng
  cardPaddingVertical?: number
  // Số dòng hiện tối đa trước khi cuộn; dòng cao (thẻ cảnh báo kèm kết quả kiểm tại chỗ) thì để ít hơn mặc định 5
  visibleRows?: number
}

// Danh sách cao vừa đúng 1…visibleRows dòng; nhiều hơn thì khung giữ chiều cao của các dòng đầu đó và cuộn bên trong (chiều cao đo
// từ dòng thật, nên dòng cao thấp khác nhau vẫn vừa khít). Không có dòng nào thì hiện câu báo trống
export function CappedList({
  rows,
  emptyText,
  gap = 0,
  cardPaddingVertical,
  visibleRows = CAPPED_LIST_VISIBLE_ROWS,
}: CappedListProps) {
  const palette = usePalette()
  // Chiều cao đo được của từng dòng trong các dòng đầu
  const [rowHeights, setRowHeights] = useState<number[]>([])

  if (rows.length === 0) {
    const emptyLine = (
      <Text variant="small" color={palette.textSecondary} style={styles.empty}>
        {emptyText}
      </Text>
    )
    return cardPaddingVertical === undefined ? <Card>{emptyLine}</Card> : emptyLine
  }

  const isCapped = rows.length > visibleRows
  // Thanh cuộn nằm ở khoảng lề bên phải (mép card, hoặc lề màn khi dòng là card riêng) chứ không đè lên chữ của dòng
  const scrollbarInset = cardPaddingVertical !== undefined ? Spacing.lg : Spacing.md
  const measuredHeights = rowHeights.slice(0, visibleRows)
  const isMeasured = measuredHeights.length === visibleRows && measuredHeights.every(height => height > 0)
  // Cao của các dòng đầu cộng khoảng cách giữa chúng
  const cappedHeight = isMeasured
    ? measuredHeights.reduce((total, height) => total + height, 0) + gap * (visibleRows - 1)
    : undefined

  const renderRow = (row: ReactNode, index: number) => (
    <View
      key={index}
      onLayout={
        index < visibleRows
          ? event => {
              const height = event.nativeEvent.layout.height
              setRowHeights(current => {
                if (current[index] === height) return current
                const next = [...current]
                next[index] = height
                return next
              })
            }
          : undefined
      }
    >
      {row}
    </View>
  )

  if (!isCapped) return <View style={{ gap }}>{rows.map(renderRow)}</View>

  return (
    <ScrollView
      style={[
        cappedHeight ? { maxHeight: cappedHeight + (cardPaddingVertical ?? 0) * 2 } : undefined,
        cardPaddingVertical !== undefined && { marginVertical: -cardPaddingVertical },
        { marginRight: -scrollbarInset },
      ]}
      contentContainerStyle={{ gap, paddingVertical: cardPaddingVertical, paddingRight: scrollbarInset }}
      // Cuộn trong khung khi khung nằm trong trang đang cuộn (Android cần cờ này)
      nestedScrollEnabled
      showsVerticalScrollIndicator
    >
      {rows.map(renderRow)}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  empty: { paddingVertical: Spacing.sm },
})
