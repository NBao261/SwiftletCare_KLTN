import { StyleSheet } from 'react-native'
import { BarChart, type stackDataItem } from 'react-native-gifted-charts'
import { Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import type { HourBar } from '@/utils/relayLog.utils'

const Y_AXIS_WIDTH = 28
const NO_OF_SECTIONS = 3
const TOP_RADIUS = 2
// Chỉ ghi nhãn giờ 0, 6, 12, 18 cho trục khỏi chồng chữ
const LABEL_EVERY_HOURS = 6

interface RelayHourlyChartProps {
  width: number
  height: number
  bars: HourBar[]
}

// Số lần đóng cắt mỗi giờ của một relay trong ngày (ANALYTICS-FR-018): cột chồng tự động (Ink, tính vào hạn mức), điều khiển tay
// (xám) và bị ép (cam: chế độ an toàn, khoá phun — là sự cố)
export function RelayHourlyChart({ width, height, bars }: RelayHourlyChartProps) {
  const palette = usePalette()
  const plotWidth = Math.max(width - Y_AXIS_WIDTH - Spacing.sm, 1)
  const slotWidth = plotWidth / Math.max(bars.length, 1)
  const barWidth = Math.max(4, slotWidth * 0.6)
  const spacing = Math.max(1, slotWidth - barWidth)
  const textStyle = [styles.axisText, { color: palette.textSecondary }]
  const maxTotal = Math.max(...bars.map(bar => bar.auto + bar.manual + bar.forced), 0)

  const stackData: stackDataItem[] = bars.map(bar => {
    const parts = [
      { value: bar.auto, color: palette.text },
      { value: bar.manual, color: palette.textSecondary },
      { value: bar.forced, color: palette.alert },
    ].filter(part => part.value > 0)
    return {
      label: bar.hour % LABEL_EVERY_HOURS === 0 ? String(bar.hour) : '',
      labelTextStyle: textStyle,
      spacing,
      // Thư viện luôn đọc stacks[0]: giờ không có lần đổi vẫn cần một đoạn trong suốt giữ chỗ
      stacks:
        parts.length === 0
          ? [{ value: 0, color: 'transparent' }]
          : parts.map((part, partIndex) => ({
              ...part,
              borderTopLeftRadius: partIndex === parts.length - 1 ? TOP_RADIUS : 0,
              borderTopRightRadius: partIndex === parts.length - 1 ? TOP_RADIUS : 0,
            })),
    }
  })

  return (
    <BarChart
      stackData={stackData}
      width={plotWidth}
      height={height - Spacing.xl}
      barWidth={barWidth}
      initialSpacing={spacing / 2}
      endSpacing={0}
      maxValue={Math.max(NO_OF_SECTIONS, Math.ceil(maxTotal / NO_OF_SECTIONS) * NO_OF_SECTIONS)}
      noOfSections={NO_OF_SECTIONS}
      yAxisLabelWidth={Y_AXIS_WIDTH}
      yAxisThickness={0}
      yAxisColor="transparent"
      xAxisColor={palette.border}
      xAxisThickness={1}
      rulesColor={palette.divider}
      rulesType="solid"
      yAxisTextStyle={textStyle}
      disableScroll
      isAnimated={false}
    />
  )
}

const styles = StyleSheet.create({
  axisText: { fontFamily: Typography.small.fontFamily, fontSize: Typography.small.fontSize },
})
