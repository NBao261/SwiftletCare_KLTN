import { StyleSheet } from 'react-native'
import { BarChart, type stackDataItem } from 'react-native-gifted-charts'
import { Spacing, Typography } from '@/constants/theme'
import { usePalette } from '@/hooks/theme/usePalette'
import { formatDecimal } from '@/utils/number.utils'

const Y_AXIS_WIDTH = 40
const NO_OF_SECTIONS = 4
const TOP_RADIUS = 4

interface EnergyBarChartProps {
  width: number
  height: number
  labels: string[]
  // kWh từng tháng; null = tải không có dòng đo trong tháng (vẽ như 0, câu chú thích nói rõ)
  misting: (number | null)[]
  ventilation: (number | null)[]
}

function getNiceMax(value: number): number {
  if (value <= 0) return NO_OF_SECTIONS
  const magnitude = 10 ** Math.floor(Math.log10(value))
  return Math.ceil(value / magnitude) * magnitude
}

// Điện năng theo tháng: cột chồng bơm phun sương (dưới) và quạt (trên), cùng màu chú thích với biểu đồ điều khiển
export function EnergyBarChart({ width, height, labels, misting, ventilation }: EnergyBarChartProps) {
  const palette = usePalette()
  const plotWidth = Math.max(width - Y_AXIS_WIDTH - Spacing.sm, 1)
  const slotWidth = plotWidth / Math.max(labels.length, 1)
  const barWidth = Math.max(8, Math.min(36, slotWidth * 0.5))
  const spacing = Math.max(4, slotWidth - barWidth)
  const textStyle = [styles.axisText, { color: palette.textSecondary }]
  const totals = labels.map((_label, index) => (misting[index] ?? 0) + (ventilation[index] ?? 0))

  const stackData: stackDataItem[] = labels.map((label, index) => {
    const parts = [
      { value: misting[index] ?? 0, color: palette.text },
      { value: ventilation[index] ?? 0, color: palette.textSecondary },
    ].filter(part => part.value > 0)
    return {
      label,
      labelTextStyle: textStyle,
      spacing,
      // Thư viện luôn đọc stacks[0]: tháng không có số vẫn cần một đoạn trong suốt giữ chỗ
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
      maxValue={getNiceMax(Math.max(...totals, 0))}
      noOfSections={NO_OF_SECTIONS}
      formatYLabel={label => formatDecimal(Number(label), Number(label) % 1 === 0 ? 0 : 1)}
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
