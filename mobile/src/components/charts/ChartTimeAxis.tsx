import { StyleSheet, View } from 'react-native'
import { Text } from '@/components/ui/text'
import { Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { getTimeAxisTickIndices } from '@/utils/chart.utils'

// Hàng nhãn trục thời gian cao 20; mỗi nhãn rộng 64 (đủ "dd/MM HH:mm" cỡ chữ nhỏ)
export const TIME_AXIS_HEIGHT = 20
const LABEL_WIDTH = 64
const DEFAULT_MAX_LABELS = 4

interface ChartTimeAxisProps {
  // Bề ngang cả biểu đồ, lề trái của vùng vẽ (cột nhãn trục Y) và bề ngang vùng vẽ: điểm i nằm ở offsetLeft + i × plotWidth / (n − 1)
  width: number
  offsetLeft: number
  plotWidth: number
  times: string[]
  formatTime: (isoDate: string) => string
  maxLabels?: number
  // Toạ độ x tâm nhãn của điểm thứ index (biểu đồ cột: tâm cặp cột); không truyền thì chia đều theo plotWidth
  positionOf?: (index: number) => number
}

// Nhãn trục thời gian tự vẽ dưới biểu đồ (user, 01/12/2026): thư viện gói mỗi nhãn trong bề ngang một khoảng giữa hai điểm, nhiều
// điểm thì nhãn bị cắt "2...". Ở đây tối đa 4 nhãn chia đều, mỗi nhãn đủ rộng; nhãn đầu canh trái, nhãn cuối canh phải để không
// tràn ra ngoài khung
export function ChartTimeAxis({
  width,
  offsetLeft,
  plotWidth,
  times,
  formatTime,
  maxLabels = DEFAULT_MAX_LABELS,
  positionOf,
}: ChartTimeAxisProps) {
  const palette = usePalette()
  const count = times.length
  const ticks = getTimeAxisTickIndices(count, maxLabels)

  return (
    <View style={[styles.row, { width }]} importantForAccessibility="no-hide-descendants">
      {ticks.map(index => {
        const x = positionOf ? positionOf(index) : offsetLeft + (count > 1 ? (index / (count - 1)) * plotWidth : 0)
        const isFirst = index === 0
        const isLast = index === count - 1 && count > 1
        let left = x - LABEL_WIDTH / 2
        if (isFirst) left = x
        if (isLast) left = x - LABEL_WIDTH
        left = Math.max(0, Math.min(left, width - LABEL_WIDTH))
        return (
          <Text
            key={index}
            numberOfLines={1}
            style={[
              styles.label,
              { left, color: palette.textSecondary, textAlign: isFirst ? 'left' : isLast ? 'right' : 'center' },
            ]}
          >
            {formatTime(times[index])}
          </Text>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { height: TIME_AXIS_HEIGHT },
  label: {
    position: 'absolute',
    top: 2,
    width: LABEL_WIDTH,
    fontFamily: Typography.small.fontFamily,
    fontSize: Typography.small.fontSize,
    lineHeight: Typography.small.lineHeight,
  },
})
