import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Text } from '@/components/ui/text'
import { BorderWidth, Radius, Spacing } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'

export const CALENDAR_DAY_TILE_WIDTH = 52
const TILE_HEIGHT = 76
const DOT_SIZE = 6

interface CalendarDayTileProps {
  date: string
  // "T4", "CN"… đã dịch
  weekdayLabel: string
  isSelected: boolean
  isToday: boolean
  hasEvents: boolean
  onSelect: (date: string) => void
  accessibilityLabel: string
}

// Một ô ngày của lịch Trang chủ chuyên gia (ảnh mẫu "My Tasks"): thứ ở trên, số ngày to ở giữa, chấm tròn dưới số khi ngày có lịch.
// Ngày đang chọn nền Ink chữ trắng, chấm Lime (user, 02/12/2026 — Lime chỉ đặt trên Ink); ngày khác nền Paper, chấm Ink; hôm nay (chưa
// chọn) viền Ink mảnh để dễ tìm
function CalendarDayTileView({
  date,
  weekdayLabel,
  isSelected,
  isToday,
  hasEvents,
  onSelect,
  accessibilityLabel,
}: CalendarDayTileProps) {
  const palette = usePalette()
  // Ô nằm trong thẻ trắng của lịch: chưa chọn nền Paper để vẫn thấy ô
  const background = isSelected ? palette.inverse : palette.surfaceStrong
  const mainColor = isSelected ? palette.onInverse : palette.text
  const subColor = isSelected ? palette.onInverseSecondary : palette.textSecondary
  const dotColor = isSelected ? palette.primary : palette.text

  return (
    <PressableScale
      onPress={() => onSelect(date)}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.tile,
        { backgroundColor: background },
        isToday && !isSelected && { borderWidth: BorderWidth.regular, borderColor: palette.text },
      ]}
    >
      <Text variant="small" color={subColor}>
        {weekdayLabel}
      </Text>
      <Text variant="heading" color={mainColor}>
        {date.slice(8, 10)}
      </Text>
      <View style={[styles.dot, { backgroundColor: hasEvents ? dotColor : 'transparent' }]} />
    </PressableScale>
  )
}

// Hàng có hàng chục ô: ô chỉ vẽ lại khi chính nó đổi
export const CalendarDayTile = memo(CalendarDayTileView)

const styles = StyleSheet.create({
  tile: {
    width: CALENDAR_DAY_TILE_WIDTH,
    height: TILE_HEIGHT,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs / 2,
  },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: Radius.full },
})
